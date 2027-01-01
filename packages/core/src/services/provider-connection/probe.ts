import type { ILLMService, ITextAdapterRegistry } from '../llm/types'
import type { IImageAdapterRegistry, IImageService } from '../image/types'
import type { IVideoAdapterRegistry } from '../video/adapter'
import type { VideoService } from '../video/service'
import { fetchLocalServiceModels } from '../llm/local-service-models'
import { testFalConnection } from '../fal/queue'
import {
  compileImageModelConfig,
  compileTextModelConfig,
  compileVideoModelConfig,
} from './compiler'
import { getProviderFamilySpec, resolveEffectiveEndpoint } from './family-catalog'
import type {
  ConnectionProbeResult,
  EnabledModelEntry,
  ModalityCapability,
  ModalityProbeStatus,
  ModelModality,
  ProviderConnection,
} from './types'

export interface ConnectionProbeDeps {
  llmService?: Pick<ILLMService, 'testConnection' | 'fetchModelList'>
  imageService?: Pick<IImageService, 'testConnection' | 'getDynamicModels'>
  videoService?: Pick<VideoService, 'testConnectionDraft'>
  textRegistry?: ITextAdapterRegistry
  imageRegistry?: IImageAdapterRegistry
  videoRegistry?: IVideoAdapterRegistry
  fetchFn?: typeof fetch
}

function extractErrorInfo(error: unknown): { error: string; errorCode?: string } {
  if (error && typeof error === 'object') {
    const rec = error as { code?: unknown; message?: unknown }
    return {
      error: typeof rec.message === 'string' && rec.message ? rec.message : String(error),
      ...(typeof rec.code === 'string' ? { errorCode: rec.code } : {}),
    }
  }
  return { error: String(error) }
}

function pickProbeEntry(capability: ModalityCapability, modelId?: string): EnabledModelEntry | undefined {
  if (modelId) {
    const matched = capability.models.find((m) => m.modelId === modelId)
    if (matched) return matched
    return {
      legacyConfigId: `draft_${capability.adapterId}_${modelId}`,
      modelId,
      enabled: true,
    }
  }
  const preferred = capability.defaultModelId
    ? capability.models.find((m) => m.enabled && m.modelId === capability.defaultModelId)
      ?? capability.models.find((m) => m.modelId === capability.defaultModelId)
    : undefined
  return preferred ?? capability.models.find((m) => m.enabled) ?? capability.models[0] ?? (
    capability.defaultModelId
      ? {
        legacyConfigId: `draft_${capability.adapterId}_${capability.defaultModelId}`,
        modelId: capability.defaultModelId,
        enabled: true,
      }
      : undefined
  )
}

/**
 * Pure in-memory probe service. Never persists draft connections or mutates storage.
 */
export class ConnectionProbeService {
  constructor(private readonly deps: ConnectionProbeDeps) {}

  async testModalityDraft(
    connection: ProviderConnection,
    modality: ModelModality,
    modelId?: string,
  ): Promise<ModalityProbeStatus> {
    const started = Date.now()
    const capability = connection.capabilities[modality]
    if (!capability) {
      return {
        modality,
        ok: false,
        latencyMs: Date.now() - started,
        error: `Modality '${modality}' is not configured on connection '${connection.id}'`,
        errorCode: 'MODALITY_NOT_CONFIGURED',
      }
    }

    const entry = pickProbeEntry(capability, modelId)
    if (!entry) {
      return {
        modality,
        ok: false,
        latencyMs: Date.now() - started,
        error: `No model configured for modality '${modality}'`,
        errorCode: 'MODEL_NOT_CONFIGURED',
      }
    }

    // Force enabled on draft copy so disabled drafts can still be tested
    const enabledDraft: ProviderConnection = { ...connection, enabled: true }
    const enabledCap: ModalityCapability = { ...capability, enabled: true }
    const enabledEntry: EnabledModelEntry = { ...entry, enabled: true }

    try {
      if (modality === 'text') {
        if (!this.deps.llmService) throw new Error('LLMService unavailable')
        const compiled = compileTextModelConfig(
          enabledDraft,
          enabledCap as ModalityCapability<'text'>,
          enabledEntry,
          this.deps.textRegistry,
        )
        const isSubscription = connection.authKind === 'oauth-subscription'
        await this.deps.llmService.testConnection(
          compiled.id,
          isSubscription
            ? { modelId: compiled.modelId, paramOverrides: compiled.paramOverrides }
            : {
              providerId: compiled.providerId,
              modelId: compiled.modelId,
              connectionConfig: compiled.connectionConfig,
              paramOverrides: compiled.paramOverrides,
              skipStoredLookup: true,
            },
        )
        return { modality, ok: true, latencyMs: Date.now() - started }
      }

      if (modality === 'image') {
        if (!this.deps.imageService) throw new Error('ImageService unavailable')
        const compiled = compileImageModelConfig(
          enabledDraft,
          enabledCap as ModalityCapability<'image'>,
          enabledEntry,
          this.deps.imageRegistry,
        )
        const imagePreview = await this.deps.imageService.testConnection({
          ...compiled,
          id: compiled.id || 'draft-test',
        })
        return { modality, ok: true, latencyMs: Date.now() - started, imagePreview }
      }

      if (!this.deps.videoService) throw new Error('VideoService unavailable')
      const compiled = compileVideoModelConfig(
        enabledDraft,
        enabledCap as ModalityCapability<'video'>,
        enabledEntry,
        this.deps.videoRegistry,
      )
      await this.deps.videoService.testConnectionDraft(compiled)
      return { modality, ok: true, latencyMs: Date.now() - started }
    } catch (error) {
      return {
        modality,
        ok: false,
        latencyMs: Date.now() - started,
        ...extractErrorInfo(error),
      }
    }
  }

  /**
   * Connection-level probe: prefers zero-token dynamic model listing when supported,
   * falling back to the first enabled modality probe (text -> image -> video).
   */
  async testConnectionDraft(connection: ProviderConnection): Promise<ConnectionProbeResult> {
    const started = Date.now()
    const spec = getProviderFamilySpec(connection.familyId)

    // 1. Local gateways (ollama / magpie / local-gateway): zero-cost loopback model listing
    if (
      (connection.familyId === 'ollama' || connection.familyId === 'magpie' || connection.familyId === 'local-gateway') &&
      connection.capabilities.text
    ) {
      try {
        const endpoint = resolveEffectiveEndpoint(connection, 'text')
        const kind = connection.capabilities.text.meta?.localServiceKind
          ?? (connection.familyId === 'ollama' ? 'ollama' : connection.familyId === 'magpie' ? 'magpie' : 'litellm')
        const models = await fetchLocalServiceModels({
          kind,
          baseURL: endpoint.baseURL,
          apiKey: endpoint.apiKey || undefined,
        })
        return {
          ok: true,
          probeMode: 'models-list',
          latencyMs: Date.now() - started,
          discoveredModelCount: models.length,
        }
      } catch (error) {
        return {
          ok: false,
          probeMode: 'models-list',
          latencyMs: Date.now() - started,
          ...extractErrorInfo(error),
        }
      }
    }

    // 1b. fal.ai: zero-cost read-only probe via Models API (avoids paid image/video generation)
    if (connection.familyId === 'fal') {
      try {
        const endpoint = resolveEffectiveEndpoint(connection, connection.capabilities.video ? 'video' : 'image')
        const res = await testFalConnection(this.deps.fetchFn ?? fetch, {
          apiKey: endpoint.apiKey,
          baseURL: endpoint.baseURL,
        })
        return {
          ok: true,
          probeMode: 'models-list',
          latencyMs: Date.now() - started,
          ...(res.discoveredModelCount !== undefined ? { discoveredModelCount: res.discoveredModelCount } : {}),
        }
      } catch (error) {
        return {
          ok: false,
          probeMode: 'models-list',
          latencyMs: Date.now() - started,
          ...extractErrorInfo(error),
        }
      }
    }

    // 2. Dynamic text model listing (zero token billing) when available
    if (
      spec.supportsDynamicModels?.text &&
      connection.authKind !== 'oauth-subscription' &&
      connection.capabilities.text &&
      this.deps.llmService
    ) {
      try {
        const textCap = connection.capabilities.text
        const entry = pickProbeEntry(textCap) ?? {
          legacyConfigId: `draft_${textCap.adapterId}`,
          modelId: textCap.defaultModelId || 'default',
          enabled: true,
        }
        const compiled = compileTextModelConfig(
          { ...connection, enabled: true },
          { ...textCap, enabled: true },
          entry,
          this.deps.textRegistry,
        )
        const models = await this.deps.llmService.fetchModelList(compiled.providerId || textCap.adapterId, compiled)
        return {
          ok: true,
          probeMode: 'models-list',
          latencyMs: Date.now() - started,
          discoveredModelCount: models.length,
        }
      } catch (error) {
        return {
          ok: false,
          probeMode: 'models-list',
          latencyMs: Date.now() - started,
          ...extractErrorInfo(error),
        }
      }
    }

    // 3. Dynamic image model listing (zero generation cost) when text not configured
    if (
      spec.supportsDynamicModels?.image &&
      connection.capabilities.image &&
      this.deps.imageService
    ) {
      try {
        const imgCap = connection.capabilities.image
        const endpoint = resolveEffectiveEndpoint(connection, 'image')
        const models = await this.deps.imageService.getDynamicModels(imgCap.adapterId, {
          apiKey: endpoint.apiKey,
          baseURL: endpoint.baseURL,
          ...(endpoint.accountId ? { accountId: endpoint.accountId } : {}),
        })
        return {
          ok: true,
          probeMode: 'models-list',
          latencyMs: Date.now() - started,
          discoveredModelCount: models.length,
        }
      } catch (error) {
        return {
          ok: false,
          probeMode: 'models-list',
          latencyMs: Date.now() - started,
          ...extractErrorInfo(error),
        }
      }
    }

    // 4. Fallback: probe first configured/enabled modality (text -> image -> video)
    const orderedModalities: ModelModality[] = ['text', 'image', 'video']
    const candidate =
      orderedModalities.find((m) => connection.capabilities[m]?.enabled) ??
      orderedModalities.find((m) => Boolean(connection.capabilities[m]))

    if (!candidate) {
      return {
        ok: false,
        probeMode: 'modality-fallback',
        latencyMs: Date.now() - started,
        error: 'No modality capability is configured on this connection',
        errorCode: 'NO_MODALITY_CONFIGURED',
      }
    }

    const result = await this.testModalityDraft(connection, candidate)
    return {
      ok: result.ok,
      probeMode: 'modality-fallback',
      latencyMs: Date.now() - started,
      ...(result.error ? { error: result.error } : {}),
      ...(result.errorCode ? { errorCode: result.errorCode } : {}),
      perModalityStatus: [result],
    }
  }
}

export function createConnectionProbeService(deps: ConnectionProbeDeps): ConnectionProbeService {
  return new ConnectionProbeService(deps)
}
