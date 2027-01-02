import { resolveTextModelMetadata } from '../model/metadata-resolver'
import type { StoredTextModelConfig, TextModel, TextProvider } from '../model/types'
import type { ITextAdapterRegistry } from '../llm/types'
import type { IImageAdapterRegistry, ImageModel, ImageModelConfig, ImageProvider } from '../image/types'
import type { IVideoAdapterRegistry } from '../video/adapter'
import { getDefaultVideoAdapterRegistry } from '../video/registry'
import { normalizeVideoBaseURL, type VideoModelConfig } from '../video-model/manager'
import {
  getAdapterIdForFamily,
  getProviderFamilySpec,
  resolveEffectiveEndpoint,
} from './family-catalog'
import type {
  EnabledModelEntry,
  ModalityCapability,
  ProviderConnection,
  ProviderConnectionsStoreV1,
} from './types'

function buildFallbackTextProvider(connection: ProviderConnection, adapterId: string, baseURL: string): TextProvider {
  const spec = getProviderFamilySpec(connection.familyId)
  return {
    id: adapterId,
    name: spec.name,
    requiresApiKey: spec.requiresApiKey,
    defaultBaseURL: baseURL,
    supportsDynamicModels: Boolean(spec.supportsDynamicModels?.text),
    ...(spec.corsRestricted?.text !== undefined ? { corsRestricted: spec.corsRestricted.text } : {}),
  }
}

function buildFallbackTextModel(adapterId: string, entry: EnabledModelEntry): TextModel {
  const snapshot = entry.modelMetaSnapshot
  if (snapshot && typeof snapshot === 'object' && typeof snapshot.id === 'string') {
    const caps = (snapshot.capabilities && typeof snapshot.capabilities === 'object')
      ? snapshot.capabilities as TextModel['capabilities']
      : { supportsTools: false }
    return {
      id: entry.modelId,
      name: typeof snapshot.name === 'string' && snapshot.name ? snapshot.name : (entry.displayName || entry.modelId),
      ...(typeof snapshot.description === 'string' ? { description: snapshot.description } : {}),
      providerId: adapterId,
      capabilities: {
        supportsTools: Boolean(caps.supportsTools),
        ...(caps.supportsReasoning !== undefined ? { supportsReasoning: Boolean(caps.supportsReasoning) } : {}),
        ...(typeof caps.maxContextLength === 'number' ? { maxContextLength: caps.maxContextLength } : {}),
      },
      parameterDefinitions: Array.isArray(snapshot.parameterDefinitions)
        ? snapshot.parameterDefinitions as TextModel['parameterDefinitions']
        : [],
      ...(snapshot.defaultParameterValues && typeof snapshot.defaultParameterValues === 'object'
        ? { defaultParameterValues: snapshot.defaultParameterValues as Record<string, unknown> }
        : {}),
    }
  }
  return {
    id: entry.modelId,
    name: entry.displayName || entry.modelId,
    providerId: adapterId,
    capabilities: { supportsTools: false },
    parameterDefinitions: [],
  }
}

export function compileTextModelConfig(
  connection: ProviderConnection,
  capability: ModalityCapability<'text'>,
  entry: EnabledModelEntry,
  textRegistry?: ITextAdapterRegistry,
): StoredTextModelConfig {
  const adapterId = capability.adapterId || getAdapterIdForFamily(connection.familyId, connection.region, 'text') || 'openai-compatible'
  const endpoint = resolveEffectiveEndpoint(connection, 'text')
  const fallbackProvider = buildFallbackTextProvider(connection, adapterId, endpoint.baseURL)
  const fallbackModel = buildFallbackTextModel(adapterId, entry)

  let providerMeta = fallbackProvider
  let modelMeta = fallbackModel
  if (textRegistry) {
    try {
      const resolved = resolveTextModelMetadata({
        providerId: adapterId,
        modelId: entry.modelId,
        registry: textRegistry,
        existingProviderMeta: fallbackProvider,
        existingModelMeta: fallbackModel,
      })
      providerMeta = resolved.providerMeta
      modelMeta = resolved.modelMeta
    } catch {
      // Keep fallback metadata for unknown/custom adapters
    }
  }

  const connectionConfig: Record<string, unknown> = {
    ...(endpoint.extraConnectionFields ?? {}),
  }
  if (connection.authKind === 'oauth-subscription') {
    if (endpoint.subscriptionRef) {
      connectionConfig.subscriptionRef = endpoint.subscriptionRef
    }
  } else {
    if (endpoint.apiKey !== '' || connection.auth.apiKey !== undefined || capability.override?.apiKey !== undefined) {
      connectionConfig.apiKey = endpoint.apiKey
    }
    if (endpoint.baseURL) {
      connectionConfig.baseURL = endpoint.baseURL
    }
    if (endpoint.accountId !== undefined) {
      connectionConfig.accountId = endpoint.accountId
    }
    if (endpoint.requestStyle !== undefined) {
      connectionConfig.requestStyle = endpoint.requestStyle
    }
    if (endpoint.customHeaders && Object.keys(endpoint.customHeaders).length > 0) {
      connectionConfig.customHeaders = { ...endpoint.customHeaders }
    }
    if (capability.meta?.localServiceKind) {
      connectionConfig.localServiceKind = capability.meta.localServiceKind
    }
  }

  const activationState = entry.activationState ?? (connection.activationState?.userConfigured !== undefined || connection.activationState?.autoEnabledBy !== undefined
    ? {
      ...(connection.activationState.userConfigured !== undefined ? { userConfigured: connection.activationState.userConfigured } : {}),
      ...(connection.activationState.autoEnabledBy !== undefined ? { autoEnabledBy: connection.activationState.autoEnabledBy } : {}),
    }
    : undefined)

  const resolvedName =
    entry.displayName && entry.displayName !== entry.modelId && entry.displayName !== modelMeta.name
      ? entry.displayName
      : connection.name

  return {
    id: entry.legacyConfigId,
    name: resolvedName,
    enabled: Boolean(connection.enabled && capability.enabled && entry.enabled),
    ...(activationState ? { activationState } : {}),
    providerId: adapterId,
    modelId: entry.modelId,
    providerMeta,
    modelMeta,
    connectionConfig,
    ...(entry.paramOverrides && Object.keys(entry.paramOverrides).length > 0
      ? { paramOverrides: { ...entry.paramOverrides } }
      : {}),
  }
}

function buildFallbackImageProvider(connection: ProviderConnection, adapterId: string, baseURL: string): ImageProvider {
  const spec = getProviderFamilySpec(connection.familyId)
  return {
    id: adapterId,
    name: spec.name,
    requiresApiKey: spec.requiresApiKey,
    defaultBaseURL: baseURL,
    supportsDynamicModels: Boolean(spec.supportsDynamicModels?.image),
    ...(spec.corsRestricted?.image !== undefined ? { corsRestricted: spec.corsRestricted.image } : {}),
  }
}

function buildFallbackImageModel(adapterId: string, entry: EnabledModelEntry): ImageModel {
  const snapshot = entry.modelMetaSnapshot
  if (snapshot && typeof snapshot === 'object' && typeof snapshot.id === 'string') {
    const caps = (snapshot.capabilities && typeof snapshot.capabilities === 'object')
      ? snapshot.capabilities as ImageModel['capabilities']
      : { text2image: true, image2image: false }
    return {
      id: entry.modelId,
      name: typeof snapshot.name === 'string' && snapshot.name ? snapshot.name : (entry.displayName || entry.modelId),
      ...(typeof snapshot.description === 'string' ? { description: snapshot.description } : {}),
      providerId: adapterId,
      capabilities: {
        ...(caps.inferred !== undefined ? { inferred: Boolean(caps.inferred) } : {}),
        text2image: Boolean(caps.text2image),
        image2image: Boolean(caps.image2image),
        ...(caps.multiImage !== undefined ? { multiImage: Boolean(caps.multiImage) } : {}),
      },
      parameterDefinitions: Array.isArray(snapshot.parameterDefinitions)
        ? snapshot.parameterDefinitions as ImageModel['parameterDefinitions']
        : [],
      ...(snapshot.defaultParameterValues && typeof snapshot.defaultParameterValues === 'object'
        ? { defaultParameterValues: snapshot.defaultParameterValues as Record<string, unknown> }
        : {}),
    }
  }
  return {
    id: entry.modelId,
    name: entry.displayName || entry.modelId,
    providerId: adapterId,
    capabilities: { text2image: true, image2image: false },
    parameterDefinitions: [],
  }
}

export function compileImageModelConfig(
  connection: ProviderConnection,
  capability: ModalityCapability<'image'>,
  entry: EnabledModelEntry,
  imageRegistry?: IImageAdapterRegistry,
): ImageModelConfig {
  const adapterId = capability.adapterId || getAdapterIdForFamily(connection.familyId, connection.region, 'image') || 'openai'
  const endpoint = resolveEffectiveEndpoint(connection, 'image')

  let provider = buildFallbackImageProvider(connection, adapterId, endpoint.baseURL)
  let model = buildFallbackImageModel(adapterId, entry)

  if (imageRegistry) {
    try {
      const adapter = imageRegistry.getAdapter(adapterId)
      provider = adapter.getProvider()
      const staticMatch = adapter.getModels().find((item) => item.id === entry.modelId)
      if (staticMatch) {
        model = staticMatch
      } else if (!entry.modelMetaSnapshot) {
        model = adapter.buildDefaultModel(entry.modelId)
      }
    } catch {
      // Fallback metadata retained
    }
  }

  const connectionConfig: Record<string, unknown> = {
    ...(endpoint.extraConnectionFields ?? {}),
  }
  if (endpoint.apiKey !== '' || connection.auth.apiKey !== undefined || capability.override?.apiKey !== undefined) {
    connectionConfig.apiKey = endpoint.apiKey
  }
  if (endpoint.baseURL) {
    connectionConfig.baseURL = endpoint.baseURL
  }
  if (endpoint.accountId !== undefined) {
    connectionConfig.accountId = endpoint.accountId
  }
  if (endpoint.customHeaders && Object.keys(endpoint.customHeaders).length > 0) {
    connectionConfig.customHeaders = { ...endpoint.customHeaders }
  }

  const activationState = entry.activationState?.userConfigured !== undefined
    ? { userConfigured: entry.activationState.userConfigured }
    : connection.activationState?.userConfigured !== undefined
      ? { userConfigured: connection.activationState.userConfigured }
      : undefined

  const resolvedName =
    entry.displayName && entry.displayName !== entry.modelId && entry.displayName !== model.name
      ? entry.displayName
      : connection.name

  return {
    ...(activationState ? { activationState } : {}),
    id: entry.legacyConfigId,
    name: resolvedName,
    providerId: adapterId,
    modelId: entry.modelId,
    enabled: Boolean(connection.enabled && capability.enabled && entry.enabled),
    connectionConfig,
    ...(entry.paramOverrides && Object.keys(entry.paramOverrides).length > 0
      ? { paramOverrides: { ...entry.paramOverrides } }
      : {}),
    provider,
    model,
  }
}

export function compileVideoModelConfig(
  connection: ProviderConnection,
  capability: ModalityCapability<'video'>,
  entry: EnabledModelEntry,
  videoRegistry: IVideoAdapterRegistry = getDefaultVideoAdapterRegistry(),
): VideoModelConfig {
  const rawAdapterId = capability.adapterId || getAdapterIdForFamily(connection.familyId, connection.region, 'video') || 'ark'
  const providerSpec = videoRegistry.getProvider(rawAdapterId) ?? videoRegistry.getProvider('ark')!
  const providerId = providerSpec.id
  const endpoint = resolveEffectiveEndpoint(connection, 'video')
  const baseURL = normalizeVideoBaseURL(endpoint.baseURL || providerSpec.defaultBaseURL)
  const spec = videoRegistry.resolveModelSpec(providerId, entry.modelId)
  const modelId = spec ? entry.modelId : providerSpec.defaultModelId

  const resolvedName =
    entry.displayName && entry.displayName !== entry.modelId && entry.displayName !== spec?.name
      ? entry.displayName
      : connection.name

  return {
    id: entry.legacyConfigId,
    providerId,
    name: resolvedName.trim() || providerSpec.id,
    modelId,
    ...(entry.customModel?.trim() ? { customModel: entry.customModel.trim() } : {}),
    baseURL,
    apiKey: endpoint.apiKey.trim(),
    enabled: Boolean(connection.enabled && capability.enabled && entry.enabled),
  }
}

export interface CompiledLegacyProjections {
  textModels: Record<string, StoredTextModelConfig | null>
  imageModels: Record<string, ImageModelConfig | null>
  videoModels: VideoModelConfig[] | null
}

export function compileStoreProjections(
  store: ProviderConnectionsStoreV1,
  textRegistry?: ITextAdapterRegistry,
  imageRegistry?: IImageAdapterRegistry,
  videoRegistry?: IVideoAdapterRegistry,
): CompiledLegacyProjections {
  const textModels: Record<string, StoredTextModelConfig | null> = {}
  const imageModels: Record<string, ImageModelConfig | null> = {}
  const videoModels: VideoModelConfig[] = []
  const seenVideoIds = new Set<string>()

  for (const tombstoneId of store.legacyTombstones.text) {
    textModels[tombstoneId] = null
  }
  for (const tombstoneId of store.legacyTombstones.image) {
    imageModels[tombstoneId] = null
  }

  for (const connection of Object.values(store.connections)) {
    if (!connection) continue

    if (connection.capabilities.text) {
      for (const entry of connection.capabilities.text.models) {
        textModels[entry.legacyConfigId] = compileTextModelConfig(
          connection,
          connection.capabilities.text,
          entry,
          textRegistry,
        )
      }
    }

    if (connection.capabilities.image) {
      for (const entry of connection.capabilities.image.models) {
        imageModels[entry.legacyConfigId] = compileImageModelConfig(
          connection,
          connection.capabilities.image,
          entry,
          imageRegistry,
        )
      }
    }

    if (connection.capabilities.video) {
      for (const entry of connection.capabilities.video.models) {
        if (seenVideoIds.has(entry.legacyConfigId)) continue
        seenVideoIds.add(entry.legacyConfigId)
        videoModels.push(compileVideoModelConfig(connection, connection.capabilities.video, entry, videoRegistry))
      }
    }
  }

  return {
    textModels,
    imageModels,
    videoModels: videoModels.length > 0 ? videoModels : null,
  }
}
