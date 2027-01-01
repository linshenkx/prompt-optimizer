import {
  estimateVideoCost,
  videoUsageCost,
} from '../video/catalog-helpers'
import {
  ARK_VIDEO_BASE_URL,
  BYTEPLUS_SEEDANCE_FAST,
  BYTEPLUS_SEEDANCE_FLAGSHIP,
  BYTEPLUS_VIDEO_BASE_URL,
  SEEDANCE_FLAGSHIP,
  SEEDANCE_MODEL,
} from '../video/seedance'
import {
  MINIMAX_CN_VIDEO_BASE_URL,
  MINIMAX_H3,
  MINIMAX_H3_HIGHSPEED,
  MINIMAX_H3_LITE,
  MINIMAX_H3_MODELS,
  MINIMAX_INTL_VIDEO_BASE_URL,
} from '../video/minimax'
import { getDefaultVideoAdapterRegistry } from '../video/registry'
import type { VideoModelSpec, VideoProviderId, VideoProviderSpec } from '../video/types'

export {
  ARK_VIDEO_BASE_URL,
  BYTEPLUS_SEEDANCE_FAST,
  BYTEPLUS_SEEDANCE_FLAGSHIP,
  BYTEPLUS_VIDEO_BASE_URL,
  estimateVideoCost,
  MINIMAX_CN_VIDEO_BASE_URL,
  MINIMAX_H3,
  MINIMAX_H3_HIGHSPEED,
  MINIMAX_H3_LITE,
  MINIMAX_H3_MODELS,
  MINIMAX_INTL_VIDEO_BASE_URL,
  SEEDANCE_FLAGSHIP,
  SEEDANCE_MODEL,
  videoUsageCost,
}
export type { VideoProviderSpec }

const defaultRegistry = getDefaultVideoAdapterRegistry()

export const VIDEO_PROVIDERS: Readonly<Record<VideoProviderId, VideoProviderSpec>> = Object.fromEntries(
  defaultRegistry.getAllProviders().map(provider => [provider.id, provider]),
) as Readonly<Record<VideoProviderId, VideoProviderSpec>>

export const VIDEO_MODEL_SPECS: readonly VideoModelSpec[] = defaultRegistry
  .getAllStaticModels()
  .map(entry => entry.model)

export function isOfficialVideoBaseURL(providerId: VideoProviderId, baseURL: string): boolean {
  return defaultRegistry.isOfficialBaseURL(providerId, baseURL)
}

export const getVideoModelSpec = (modelId: string, providerId?: VideoProviderId): VideoModelSpec | undefined =>
  defaultRegistry.getModelSpec(modelId, providerId)

export const resolveVideoModelSpec = (providerId: VideoProviderId, modelId: string): VideoModelSpec | undefined =>
  defaultRegistry.resolveModelSpec(providerId, modelId)

export const listVideoModelPresets = (providerId: VideoProviderId, retainedModelId?: string): VideoModelSpec[] =>
  defaultRegistry.listModelPresets(providerId, retainedModelId)

type VideoModelEndpoint = { providerId: VideoProviderId; baseURL: string; modelId: string; customModel?: string }

export function resolveVideoConfigModel<T extends VideoModelEndpoint>(config: T, modelId: string): T | undefined {
  if (modelId === config.modelId) return config
  const spec = defaultRegistry.resolveModelSpec(config.providerId, modelId)
  if (!spec || spec.legacy || config.customModel || !isOfficialVideoBaseURL(config.providerId, config.baseURL)) return undefined
  return { ...config, modelId }
}

export const videoWireModel = (config: { modelId: string; customModel?: string }) => config.customModel || config.modelId
export const DEFAULT_VIDEO_PARAMS = { duration: 4, ratio: '16:9', resolution: '480p' } as const

export function videoTokenRate(model: string, baseURL?: string) {
  if (!baseURL || !isOfficialVideoBaseURL('ark', baseURL)) return null
  if (model === SEEDANCE_MODEL) return 37
  return model === SEEDANCE_FLAGSHIP ? 70 : null
}
