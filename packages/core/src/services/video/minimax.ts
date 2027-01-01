import {
  fullVideoCapabilities,
  isOfficialUrlForSpec,
  VIDEO_ADAPTIVE_RATIOS,
  VIDEO_STANDARD_RATIOS,
  videoChooseParam,
  videoDurationRange,
  videoToggleParam,
} from './catalog-helpers'
import type { IVideoProviderAdapter, VideoAdapterConfig } from './adapter'
import { encodedTaskId, httpsVideoUrl, multimodalContent, readTaskId, readVideoUsage, requestVideoJSON, videoRequestRejected } from './http'
import type { VideoGenerationInput, VideoModelSpec, VideoProviderSpec, VideoTaskResult, VideoTaskStatus } from './types'

export const MINIMAX_H3 = 'MiniMax-H3'
export const MINIMAX_H3_HIGHSPEED = 'MiniMax-H3-Highspeed'
export const MINIMAX_H3_LITE = 'MiniMax-H3-Lite'
export const MINIMAX_H3_MODELS: readonly string[] = [MINIMAX_H3_LITE, MINIMAX_H3_HIGHSPEED, MINIMAX_H3]
export const MINIMAX_CN_VIDEO_BASE_URL = 'https://api.minimax.cn'
export const MINIMAX_INTL_VIDEO_BASE_URL = 'https://api.minimax.io'

export const MINIMAX_CN_VIDEO_PROVIDER: VideoProviderSpec = {
  id: 'minimax',
  name: 'MiniMax',
  labelKey: 'video.providers.minimax',
  defaultBaseURL: MINIMAX_CN_VIDEO_BASE_URL,
  acceptedOfficialBaseURLs: [MINIMAX_CN_VIDEO_BASE_URL, 'https://api.minimaxi.com'],
  currency: 'CNY',
  apiKeyUrl: 'https://platform.minimax.cn/console/keys',
  envKeys: ['VITE_MINIMAX_API_KEY', 'MINIMAX_API_KEY'],
  defaultModelId: MINIMAX_H3_LITE,
  supportsDynamicModels: false,
}

export const MINIMAX_INTL_VIDEO_PROVIDER: VideoProviderSpec = {
  id: 'minimax-intl',
  name: 'MiniMax (Global)',
  labelKey: 'video.providers.minimaxIntl',
  defaultBaseURL: MINIMAX_INTL_VIDEO_BASE_URL,
  currency: 'USD',
  apiKeyUrl: 'https://platform.minimax.io/user-center/basic-information/interface-key',
  envKeys: ['VITE_MINIMAX_INTL_API_KEY', 'MINIMAX_INTL_API_KEY'],
  defaultModelId: MINIMAX_H3_LITE,
  supportsDynamicModels: false,
}

function fixedPricing(
  provider: VideoProviderSpec,
  basis: 'duration' | 'clip',
  rates: Record<string, number>,
  extraImageRate = 0,
): VideoModelSpec['pricing'] {
  return {
    estimate(params, { baseURL, images }) {
      const rate = rates[basis === 'duration' ? String(params.resolution) : params.resolution + '/' + params.duration]
      if (!isOfficialUrlForSpec(provider, baseURL) || rate == null) return null
      const imageCost = Math.max(0, images.length - 5) * extraImageRate
      const amount = rate * (basis === 'duration' ? Number(params.duration) : 1) + imageCost
      return { amount, currency: provider.currency, basis: imageCost > 0 ? 'durationAndImages' : basis, estimated: true }
    },
  }
}

function hailuoSpec(
  provider: VideoProviderSpec,
  id: string,
  name: string,
  text2video: boolean,
  firstLastFrame: boolean,
  rates: Record<string, number>,
): VideoModelSpec {
  const resolutions = ['768P', '1080P']
  const params = [
    videoChooseParam('resolution', firstLastFrame ? ['512P', ...resolutions] : resolutions),
    videoChooseParam('duration', [6, 10]),
    videoToggleParam('promptOptimizer'),
  ]
  return {
    id, name, providerId: provider.id, legacy: true,
    capabilities: { text2video, firstFrame: true, firstLastFrame, maxReferenceImages: 0, supportsCancel: false },
    params,
    resolveParams(draft, { images }) {
      return [
        firstLastFrame && images.some(image => image.role === 'last_frame') ? videoChooseParam('resolution', resolutions) : params[0],
        draft.resolution === '1080P' ? videoChooseParam('duration', [6]) : params[1],
        params[2],
      ]
    },
    pricing: fixedPricing(provider, 'clip', rates),
  }
}

function h3Spec(
  provider: VideoProviderSpec,
  id: string,
  name: string,
  rates: Record<string, number>,
  extraImageRate: number,
): VideoModelSpec {
  const params = [
    videoDurationRange(4, 15, id === MINIMAX_H3_LITE ? 4 : 6),
    videoChooseParam('resolution', Object.keys(rates)),
    videoChooseParam('ratio', VIDEO_ADAPTIVE_RATIOS),
    videoToggleParam('audio'),
  ]
  return {
    id, name, providerId: provider.id,
    capabilities: fullVideoCapabilities(9, false),
    params,
    resolveParams(_draft, { mode }) {
      const options = mode === 'frames' ? ['adaptive'] : mode === 'text2video' || id === MINIMAX_H3_LITE ? VIDEO_STANDARD_RATIOS : VIDEO_ADAPTIVE_RATIOS
      return [params[0], params[1], videoChooseParam('ratio', options), params[3]]
    },
    pricing: fixedPricing(provider, 'duration', rates, extraImageRate),
  }
}

const hailuo23CN = { '768P/6': 2, '768P/10': 4, '1080P/6': 3.5 }
const hailuo23USD = { '768P/6': .28, '768P/10': .56, '1080P/6': .49 }

export const MINIMAX_CN_VIDEO_MODELS: readonly VideoModelSpec[] = [
  h3Spec(MINIMAX_CN_VIDEO_PROVIDER, MINIMAX_H3_LITE, 'MiniMax H3 Lite', { '480P': .16, '768P': .26 }, .13),
  h3Spec(MINIMAX_CN_VIDEO_PROVIDER, MINIMAX_H3_HIGHSPEED, 'MiniMax H3 Highspeed', { '480P': .26, '768P': .40 }, .20),
  h3Spec(MINIMAX_CN_VIDEO_PROVIDER, MINIMAX_H3, 'MiniMax H3', { '768P': .50, '2K': .80 }, .20),
  hailuoSpec(MINIMAX_CN_VIDEO_PROVIDER, 'MiniMax-Hailuo-2.3', 'Hailuo 2.3', true, false, hailuo23CN),
  hailuoSpec(MINIMAX_CN_VIDEO_PROVIDER, 'MiniMax-Hailuo-2.3-Fast', 'Hailuo 2.3 Fast', false, false, { '768P/6': 1.35, '768P/10': 2.25, '1080P/6': 2.31 }),
  hailuoSpec(MINIMAX_CN_VIDEO_PROVIDER, 'MiniMax-Hailuo-02', 'Hailuo 02', true, true, { '512P/6': .6, '512P/10': 1, ...hailuo23CN }),
]

export const MINIMAX_INTL_VIDEO_MODELS: readonly VideoModelSpec[] = [
  h3Spec(MINIMAX_INTL_VIDEO_PROVIDER, MINIMAX_H3_LITE, 'MiniMax H3 Lite', { '480P': .025, '768P': .04 }, .02),
  h3Spec(MINIMAX_INTL_VIDEO_PROVIDER, MINIMAX_H3_HIGHSPEED, 'MiniMax H3 Highspeed', { '480P': .04, '768P': .06 }, .03),
  h3Spec(MINIMAX_INTL_VIDEO_PROVIDER, MINIMAX_H3, 'MiniMax H3', { '768P': .08, '2K': .13 }, .04),
  hailuoSpec(MINIMAX_INTL_VIDEO_PROVIDER, 'MiniMax-Hailuo-2.3', 'Hailuo 2.3', true, false, hailuo23USD),
  hailuoSpec(MINIMAX_INTL_VIDEO_PROVIDER, 'MiniMax-Hailuo-2.3-Fast', 'Hailuo 2.3 Fast', false, false, { '768P/6': .19, '768P/10': .32, '1080P/6': .33 }),
  hailuoSpec(MINIMAX_INTL_VIDEO_PROVIDER, 'MiniMax-Hailuo-02', 'Hailuo 02', true, true, { '512P/6': .10, '512P/10': .15, ...hailuo23USD }),
]

const statuses: ReadonlyMap<string, VideoTaskStatus> = new Map([
  ['preparing', 'queued'], ['queueing', 'queued'], ['queued', 'queued'], ['pending', 'queued'],
  ['processing', 'running'], ['running', 'running'],
  ['success', 'succeeded'], ['succeeded', 'succeeded'],
  ['fail', 'failed'], ['failed', 'failed'], ['cancelled', 'cancelled'], ['expired', 'expired'],
])

export class MiniMaxVideoAdapter implements IVideoProviderAdapter {
  constructor(
    private readonly send: typeof fetch,
    private readonly providerId: 'minimax' | 'minimax-intl' = 'minimax',
  ) {}

  getProvider(): VideoProviderSpec {
    return this.providerId === 'minimax-intl' ? MINIMAX_INTL_VIDEO_PROVIDER : MINIMAX_CN_VIDEO_PROVIDER
  }

  getModels(): VideoModelSpec[] {
    return [...(this.providerId === 'minimax-intl' ? MINIMAX_INTL_VIDEO_MODELS : MINIMAX_CN_VIDEO_MODELS)]
  }

  buildDefaultModel(modelId: string): VideoModelSpec {
    const provider = this.getProvider()
    return {
      id: modelId,
      providerId: provider.id,
      name: modelId,
      capabilities: fullVideoCapabilities(9, false),
      params: [
        videoDurationRange(4, 15, 6),
        videoChooseParam('resolution', ['480P', '768P']),
        videoChooseParam('ratio', VIDEO_ADAPTIVE_RATIOS),
        videoToggleParam('audio'),
      ],
      pricing: { estimate: () => null },
    }
  }

  private async request(config: VideoAdapterConfig, method: string, path: string, body?: unknown) {
    const providerSpec = config.providerId === 'minimax-intl' ? MINIMAX_INTL_VIDEO_PROVIDER : MINIMAX_CN_VIDEO_PROVIDER
    const data = await requestVideoJSON(this.send, config, 'MiniMax', method, path, body, { providerSpec })
    const code = data?.base_resp?.status_code
    if (code != null && code !== 0) {
      if (Number(code) === 1004 || Number(code) === 2049) throw videoRequestRejected('video.error.auth')
      const message = 'MiniMax API ' + code + (data.base_resp.status_msg ? ': ' + data.base_resp.status_msg : '')
      throw [1000, 1001, 1024, 1033, 2066].includes(Number(code)) ? new Error(message) : videoRequestRejected(message)
    }
    return data
  }

  async testConnection(config: VideoAdapterConfig) {
    // MiniMax List Files is a read-only GET. Its documented success envelope contains
    // base_resp.status_code=0 and a files array, which may be empty.
    // https://platform.minimax.io/docs/api-reference/file-management-list
    const data = await this.request(config, 'GET', '/v1/files/list')
    if (data?.base_resp?.status_code !== 0 || !Array.isArray(data.files)) throw new Error('video.error.connectionResponse')
  }

  async create(config: VideoAdapterConfig, input: VideoGenerationInput) {
    const { model, prompt, params, references } = input
    const { resolution, duration } = params
    const v2 = MINIMAX_H3_MODELS.includes(config.modelId)
    const payload = v2
      ? {
          model, content: multimodalContent(input), resolution, duration, ratio: params.ratio,
          generate_audio: params.audio, aigc_watermark: false,
        }
      : {
          model, prompt, resolution, duration, prompt_optimizer: params.promptOptimizer,
          ...Object.fromEntries(references.map(ref => [ref.role + '_image', ref.url])),
        }
    const data = await this.request(config, 'POST', v2 ? '/v2/video_generation' : '/v1/video_generation', payload)
    const rawId = data?.task?.id ?? data?.task_id ?? data?.id
    return readTaskId(typeof rawId === 'number' && Number.isSafeInteger(rawId) ? String(rawId) : rawId)
  }

  async query(config: VideoAdapterConfig, id: string): Promise<VideoTaskResult> {
    const encoded = encodedTaskId(id)
    const data = await this.request(config, 'GET', MINIMAX_H3_MODELS.includes(config.modelId)
      ? '/v2/query/video_generation/' + encoded : '/v1/query/video_generation?task_id=' + encoded)
    const task = data?.task ?? data
    const status = statuses.get(String(task?.status).toLowerCase())
    const returnedId = task?.task_id ?? task?.id
    if (!status || (returnedId == null ? '' : String(returnedId)) !== id) throw new Error('video.error.status')
    const usage = readVideoUsage(task.usage)
    const error = task.error?.message ?? task.error_message
    if (status !== 'succeeded') return { id, status, ...(usage && { usage }), ...(typeof error === 'string' && { error }) }
    let videoUrl = httpsVideoUrl(task.content?.url ?? task.content?.video_url ?? task.video_url ?? task.download_url)
    const fileId = task.file_id ?? task.content?.file_id
    if (!videoUrl && (typeof fileId === 'string' || typeof fileId === 'number') && String(fileId)) {
      const result = await this.request(config, 'GET', '/v1/files/retrieve?file_id=' + encodeURIComponent(fileId))
      videoUrl = httpsVideoUrl(result?.file?.download_url)
    }
    if (!videoUrl) throw new Error('video.error.result')
    return { id, status, videoUrl, ...(usage && { usage }) }
  }
}
