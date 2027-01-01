import type {
  VideoGenerationInput,
  VideoModelSpec,
  VideoProviderId,
  VideoProviderSpec,
  VideoTaskResult,
} from './types'

export interface VideoAdapterConfig {
  id: string
  providerId: VideoProviderId
  name: string
  modelId: string
  customModel?: string
  baseURL: string
  apiKey: string
  enabled: boolean
}

export interface IVideoProviderAdapter {
  getProvider(): VideoProviderSpec
  getModels(): VideoModelSpec[]
  getModelsAsync?(config: VideoAdapterConfig): Promise<VideoModelSpec[]>
  buildDefaultModel(modelId: string): VideoModelSpec
  testConnection(config: VideoAdapterConfig): Promise<void>
  create(config: VideoAdapterConfig, input: VideoGenerationInput): Promise<string>
  query(config: VideoAdapterConfig, id: string): Promise<VideoTaskResult>
  cancel?(config: VideoAdapterConfig, id: string): Promise<void>
}

export interface IVideoAdapterRegistry {
  getAdapter(providerId: string): IVideoProviderAdapter
  get(providerId: VideoProviderId): IVideoProviderAdapter
  hasProvider(providerId: string): boolean
  getAllProviders(): VideoProviderSpec[]
  getProvider(providerId: string): VideoProviderSpec | undefined
  getStaticModels(providerId: string): VideoModelSpec[]
  getDynamicModels(providerId: string, config: VideoAdapterConfig): Promise<VideoModelSpec[]>
  getModels(providerId: string, config?: VideoAdapterConfig): Promise<VideoModelSpec[]>
  getAllStaticModels(): Array<{ provider: VideoProviderSpec; model: VideoModelSpec }>
  getModelSpec(modelId: string, providerId?: VideoProviderId): VideoModelSpec | undefined
  resolveModelSpec(providerId: VideoProviderId, modelId: string): VideoModelSpec | undefined
  listModelPresets(providerId: VideoProviderId, retainedModelId?: string): VideoModelSpec[]
  isOfficialBaseURL(providerId: VideoProviderId, baseURL: string): boolean
  supportsDynamicModels(providerId: string): boolean
  validateProviderModel(providerId: string, modelId: string): boolean
}
