import {
  concreteRatioResolver,
  estimateVideoCost,
  fullVideoCapabilities,
  isOfficialUrlForSpec,
  VIDEO_ADAPTIVE_RATIOS,
  VIDEO_STANDARD_RATIOS,
  videoChooseParam,
  videoDurationRange,
  videoToggleParam,
  videoUsageCost,
} from './catalog-helpers'
import type { IVideoProviderAdapter, VideoAdapterConfig } from './adapter'
import { encodedTaskId, httpsVideoUrl, multimodalContent, readTaskId, readVideoUsage, requestVideoJSON, validateVideoImages } from './http'
import { checkVideoInputCompatibility, inferVideoCapabilityMode, resolveVideoParams } from './params'
import { VIDEO_STATUSES, type VideoGenerationInput, type VideoModelSpec, type VideoParams, type VideoProviderSpec, type VideoTaskResult } from './types'

export const SEEDANCE_MODEL = 'doubao-seedance-2-0-fast-260128'
export const SEEDANCE_FLAGSHIP = 'doubao-seedance-2-5-260628'
export const BYTEPLUS_SEEDANCE_FLAGSHIP = 'dreamina-seedance-2-5-260628'
export const BYTEPLUS_SEEDANCE_FAST = 'dreamina-seedance-2-0-fast-260128'
export const ARK_VIDEO_BASE_URL = 'https://ark.cn-beijing.volces.com/api/v3'
export const BYTEPLUS_VIDEO_BASE_URL = 'https://ark.ap-southeast.bytepluses.com/api/v3'

export const ARK_VIDEO_PROVIDER: VideoProviderSpec = {
  id: 'ark',
  name: 'Volcengine Ark',
  labelKey: 'video.providers.ark',
  defaultBaseURL: ARK_VIDEO_BASE_URL,
  currency: 'CNY',
  apiKeyUrl: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
  envKeys: ['VITE_SEEDANCE_API_KEY', 'ARK_API_KEY', 'VITE_ARK_API_KEY', 'VITE_SEEDREAM_API_KEY'],
  defaultModelId: SEEDANCE_MODEL,
  supportsDynamicModels: false,
}

export const BYTEPLUS_VIDEO_PROVIDER: VideoProviderSpec = {
  id: 'byteplus',
  name: 'BytePlus ModelArk',
  labelKey: 'video.providers.byteplus',
  defaultBaseURL: BYTEPLUS_VIDEO_BASE_URL,
  currency: 'USD',
  apiKeyUrl: 'https://console.byteplus.com/ark/region:ark+ap-southeast-1/apiKey',
  envKeys: ['VITE_BYTEPLUS_API_KEY', 'BYTEPLUS_API_KEY'],
  defaultModelId: BYTEPLUS_SEEDANCE_FAST,
  supportsDynamicModels: false,
}

const flagshipParams = [
  videoDurationRange(4, 30, 5),
  videoChooseParam('resolution', ['480p', '720p', '1080p'], '720p'),
  videoChooseParam('ratio', VIDEO_ADAPTIVE_RATIOS),
  videoToggleParam('audio'),
]

const fastParams = [
  videoDurationRange(4, 15, 4),
  videoChooseParam('resolution', ['480p', '720p']),
  videoChooseParam('ratio', VIDEO_STANDARD_RATIOS),
  videoToggleParam('audio'),
]

function tokenPricing(
  provider: VideoProviderSpec,
  rates: number | Record<string, number>,
): VideoModelSpec['pricing'] {
  const rateFor = (params: VideoParams) => typeof rates === 'number' ? rates : rates[String(params.resolution)]
  return {
    estimate(params, { baseURL }) {
      const rate = rateFor(params)
      return isOfficialUrlForSpec(provider, baseURL) && rate != null
        ? { amount: estimateVideoCost(params, rate), currency: provider.currency, basis: 'outputTokens', estimated: true } : null
    },
    actual(usage, params, { baseURL }) {
      const rate = rateFor(params)
      return isOfficialUrlForSpec(provider, baseURL) && usage.outputTokens != null && rate != null
        ? { amount: videoUsageCost(usage.outputTokens, rate), currency: provider.currency, basis: 'outputTokens' } : null
    },
  }
}

export const ARK_VIDEO_MODELS: readonly VideoModelSpec[] = [
  {
    id: SEEDANCE_FLAGSHIP, providerId: 'ark', name: 'Seedance 2.5',
    capabilities: fullVideoCapabilities(4, true),
    params: flagshipParams, resolveParams: concreteRatioResolver(flagshipParams),
    pricing: tokenPricing(ARK_VIDEO_PROVIDER, 70),
  },
  {
    id: SEEDANCE_MODEL, providerId: 'ark', name: 'Seedance 2.0 Fast',
    capabilities: fullVideoCapabilities(4, true),
    params: fastParams,
    pricing: tokenPricing(ARK_VIDEO_PROVIDER, 37),
  },
]

export const BYTEPLUS_VIDEO_MODELS: readonly VideoModelSpec[] = [
  {
    id: BYTEPLUS_SEEDANCE_FLAGSHIP, providerId: 'byteplus', name: 'Dreamina Seedance 2.5',
    capabilities: fullVideoCapabilities(4, true),
    params: flagshipParams, resolveParams: concreteRatioResolver(flagshipParams),
    pricing: tokenPricing(BYTEPLUS_VIDEO_PROVIDER, { '480p': 10.7, '720p': 10.7, '1080p': 11.7 }),
  },
  {
    id: BYTEPLUS_SEEDANCE_FAST, providerId: 'byteplus', name: 'Dreamina Seedance 2.0 Fast',
    capabilities: fullVideoCapabilities(4, true),
    params: fastParams,
    pricing: tokenPricing(BYTEPLUS_VIDEO_PROVIDER, 5.6),
  },
]

const ALL_ARK_MODELS = [...ARK_VIDEO_MODELS, ...BYTEPLUS_VIDEO_MODELS]

export function buildSeedanceRequest(input: VideoGenerationInput) {
  if (!input.model.trim() || !input.prompt.trim()) throw new Error('video.error.request')
  const targetModel = input.modelId ?? input.model
  const spec = ALL_ARK_MODELS.find(s => s.id === targetModel && (!input.providerId || s.providerId === input.providerId))
    ?? ARK_VIDEO_MODELS.find(s => s.id === SEEDANCE_MODEL)!
  const mode = input.capabilityMode ?? inferVideoCapabilityMode(input.references)
  const compatibility = checkVideoInputCompatibility(spec, mode, input.references)
  if (!compatibility.compatible) throw new Error(compatibility.reasonKey)
  validateVideoImages(input)
  const { params } = resolveVideoParams(spec, input.params, { mode, images: input.references })
  return {
    model: input.model, content: multimodalContent(input), duration: params.duration,
    resolution: params.resolution, ratio: params.ratio, generate_audio: params.audio, watermark: false,
  }
}

function expiration(url: string, updated: unknown) {
  const query = new URL(url).searchParams
  const stamp = query.get('X-Tos-Date')?.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/)
  const ttl = Number(query.get('X-Tos-Expires'))
  if (stamp && ttl > 0 && Number.isFinite(ttl)) {
    const [, y, m, d, h, min, s] = stamp
    return Date.UTC(+y, +m - 1, +d, +h, +min, +s) + ttl * 1000
  }
  return (Number(updated) * 1000 || Date.now()) + 86_400_000
}

export class ArkVideoAdapter implements IVideoProviderAdapter {
  constructor(
    private readonly send: typeof fetch,
    private readonly providerId: 'ark' | 'byteplus' = 'ark',
  ) {}

  getProvider(): VideoProviderSpec {
    return this.providerId === 'byteplus' ? BYTEPLUS_VIDEO_PROVIDER : ARK_VIDEO_PROVIDER
  }

  getModels(): VideoModelSpec[] {
    return [...(this.providerId === 'byteplus' ? BYTEPLUS_VIDEO_MODELS : ARK_VIDEO_MODELS)]
  }

  buildDefaultModel(modelId: string): VideoModelSpec {
    return {
      id: modelId,
      providerId: this.providerId,
      name: modelId,
      capabilities: fullVideoCapabilities(4, true),
      params: flagshipParams,
      resolveParams: concreteRatioResolver(flagshipParams),
      pricing: { estimate: () => null },
    }
  }

  private request(config: VideoAdapterConfig, method: string, suffix: string, body?: unknown) {
    const provider = config.providerId === 'byteplus' ? BYTEPLUS_VIDEO_PROVIDER : ARK_VIDEO_PROVIDER
    const label = provider.id === 'byteplus' ? 'BytePlus' : 'Ark'
    return requestVideoJSON(this.send, config, label, method, '/contents/generations/tasks' + suffix, body, {
      providerSpec: provider,
    })
  }

  async testConnection(config: VideoAdapterConfig) {
    const result = await this.request(config, 'GET', '?page_size=1')
    if (!Array.isArray(result?.items)) throw new Error('video.error.connectionResponse')
  }

  async create(config: VideoAdapterConfig, input: VideoGenerationInput) {
    const result = await this.request(config, 'POST', '', buildSeedanceRequest(input))
    return readTaskId(result?.id)
  }

  async query(config: VideoAdapterConfig, id: string): Promise<VideoTaskResult> {
    const result = await this.request(config, 'GET', '/' + encodedTaskId(id))
    const status = result?.status
    if (!VIDEO_STATUSES.includes(status) || result.id !== id) throw new Error('video.error.status')
    const videoUrl = httpsVideoUrl(result.content?.video_url)
    if (status === 'succeeded' && !videoUrl) throw new Error('video.error.result')
    const usage = readVideoUsage(result.usage)
    return {
      id, status, ...(usage && { usage }),
      ...(videoUrl && { videoUrl, expiresAt: expiration(videoUrl, result.updated_at) }),
      ...(typeof result.error?.message === 'string' && { error: result.error.message }),
    }
  }

  async cancel(config: VideoAdapterConfig, id: string) {
    await this.request(config, 'DELETE', '/' + encodedTaskId(id))
  }
}
