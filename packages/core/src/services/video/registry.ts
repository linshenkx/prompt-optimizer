import { AbstractAdapterRegistry } from '../adapters/abstract-registry'
import type { IVideoAdapterRegistry, IVideoProviderAdapter, VideoAdapterConfig } from './adapter'
import { isOfficialUrlForSpec } from './catalog-helpers'
import { DashScopeVideoAdapter } from './adapters/dashscope'
import { FalVideoAdapter } from './adapters/fal'
import { GeminiVideoAdapter } from './adapters/gemini'
import { SiliconFlowVideoAdapter } from './adapters/siliconflow'
import { MiniMaxVideoAdapter } from './minimax'
import { ArkVideoAdapter } from './seedance'
import type { VideoModelSpec, VideoProviderId, VideoProviderSpec } from './types'

export class VideoAdapterRegistry
  extends AbstractAdapterRegistry<
    IVideoProviderAdapter,
    VideoProviderSpec,
    VideoModelSpec,
    VideoAdapterConfig
  >
  implements IVideoAdapterRegistry
{
  private readonly sendFn: typeof fetch

  constructor(send: typeof fetch = fetch) {
    // Pass via property before initializeAdapters runs via super()?
    // Note: super() calls initializeAdapters() before subclass field initializers run,
    // so initializeAdapters registers lazily-bound closures using `(...args) => this.sendFn(...args)`.
    super()
    this.sendFn = send
  }

  protected initializeAdapters(): void {
    const dispatch: typeof fetch = (...args) => this.sendFn(...args)
    this.registerAdapter(new ArkVideoAdapter(dispatch, 'ark'))
    this.registerAdapter(new ArkVideoAdapter(dispatch, 'byteplus'))
    this.registerAdapter(new MiniMaxVideoAdapter(dispatch, 'minimax'))
    this.registerAdapter(new MiniMaxVideoAdapter(dispatch, 'minimax-intl'))
    this.registerAdapter(new SiliconFlowVideoAdapter(dispatch))
    this.registerAdapter(new DashScopeVideoAdapter(dispatch))
    this.registerAdapter(new GeminiVideoAdapter(dispatch))
    this.registerAdapter(new FalVideoAdapter(dispatch))
    this.preloadStaticModels()
  }

  public registerAdapter(adapter: IVideoProviderAdapter): void {
    const provider = adapter.getProvider()
    this.adapters.set(provider.id.toLowerCase(), adapter)
    this.staticModelsCache.set(provider.id.toLowerCase(), adapter.getModels())
  }

  protected getProviderFromAdapter(adapter: IVideoProviderAdapter): VideoProviderSpec {
    return adapter.getProvider()
  }

  protected getModelsFromAdapter(adapter: IVideoProviderAdapter): VideoModelSpec[] {
    return adapter.getModels()
  }

  protected async getModelsAsyncFromAdapter(
    adapter: IVideoProviderAdapter,
    config: VideoAdapterConfig,
  ): Promise<VideoModelSpec[]> {
    if (!adapter.getModelsAsync) {
      throw this.createDynamicModelUnsupportedError(adapter.getProvider())
    }
    return await adapter.getModelsAsync(config)
  }

  protected getProviderTypeDescription(): string {
    return 'video provider'
  }

  public get(providerId: VideoProviderId): IVideoProviderAdapter {
    return this.getAdapter(providerId)
  }

  public hasProvider(providerId: string): boolean {
    return this.adapters.has(providerId.toLowerCase())
  }

  public getProvider(providerId: string): VideoProviderSpec | undefined {
    const adapter = this.adapters.get(providerId.toLowerCase())
    return adapter?.getProvider()
  }

  public getModelSpec(modelId: string, providerId?: VideoProviderId): VideoModelSpec | undefined {
    if (providerId) {
      const staticMatch = this.getStaticModels(providerId).find(spec => spec.id === modelId)
      if (staticMatch) return staticMatch
      const provider = this.getProvider(providerId)
      if (provider?.supportsCustomModels && modelId.trim()) {
        return this.getAdapter(providerId).buildDefaultModel(modelId.trim())
      }
      return undefined
    }
    for (const provider of this.getAllProviders()) {
      const match = this.getStaticModels(provider.id).find(spec => spec.id === modelId)
      if (match) return match
    }
    return undefined
  }

  public resolveModelSpec(providerId: VideoProviderId, modelId: string): VideoModelSpec | undefined {
    if (!this.hasProvider(providerId) || !modelId.trim()) return undefined
    const staticMatch = this.getStaticModels(providerId).find(spec => spec.id === modelId)
    if (staticMatch) return staticMatch
    const adapter = this.getAdapter(providerId)
    if (adapter.getProvider().supportsCustomModels) {
      return adapter.buildDefaultModel(modelId.trim())
    }
    return undefined
  }

  public listModelPresets(providerId: VideoProviderId, retainedModelId?: string): VideoModelSpec[] {
    const models = this.getStaticModels(providerId)
    const filtered = models.filter(spec => !spec.legacy || spec.id === retainedModelId)
    if (
      retainedModelId &&
      this.getProvider(providerId)?.supportsCustomModels &&
      !filtered.some(spec => spec.id === retainedModelId)
    ) {
      return [...filtered, this.getAdapter(providerId).buildDefaultModel(retainedModelId)]
    }
    return filtered
  }

  public isOfficialBaseURL(providerId: VideoProviderId, baseURL: string): boolean {
    const provider = this.getProvider(providerId)
    return provider ? isOfficialUrlForSpec(provider, baseURL) : false
  }
}

let defaultRegistryInstance: VideoAdapterRegistry | null = null

export function getDefaultVideoAdapterRegistry(): VideoAdapterRegistry {
  if (!defaultRegistryInstance) {
    defaultRegistryInstance = new VideoAdapterRegistry()
  }
  return defaultRegistryInstance
}

export function createVideoAdapterRegistry(send: typeof fetch = fetch): VideoAdapterRegistry {
  return new VideoAdapterRegistry(send)
}
