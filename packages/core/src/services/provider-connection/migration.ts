import type { ModelConfig, StoredTextModelConfig } from '../model/types'
import { isLegacyConfig, isTextModelConfig } from '../model/converter'
import type { ITextAdapterRegistry } from '../llm/types'
import type { IImageAdapterRegistry, ImageModelConfig } from '../image/types'
import type { VideoModelConfig } from '../video-model/manager'
import type { LocalServiceKind } from '../llm/local-discovery'
import {
  getProviderFamilySpec,
  isOfficialBaseURLForFamily,
  mapLegacyProviderToFamily,
  normalizeBaseURLForFamily,
  normalizeUrlString,
} from './family-catalog'
import {
  compileImageModelConfig,
  compileTextModelConfig,
  compileVideoModelConfig,
} from './compiler'
import { canonicalJson, sha256HexSync } from './sha256'
import type {
  ConnectionRegion,
  EnabledModelEntry,
  LegacyRefMapping,
  LegacySyncStampV1,
  ModalityCapability,
  ModelModality,
  ProviderConnection,
  ProviderConnectionsStoreV1,
  ProviderFamilyId,
  ProviderMigrationSummary,
  RequestStyle,
} from './types'

export interface LegacyRecordsBundle {
  textModels: Record<string, StoredTextModelConfig | Record<string, unknown> | null>
  imageModels: Record<string, ImageModelConfig | null>
  videoModels: VideoModelConfig[] | null
}

export interface MigrationResult {
  store: ProviderConnectionsStoreV1
  report: ProviderMigrationSummary
}

export interface InvariantCheckResult {
  ok: boolean
  errors: string[]
}

export function computeLegacySyncStamp(
  rawText: string | null,
  rawImage: string | null,
  rawVideo: string | null,
  now = Date.now(),
): LegacySyncStampV1 {
  return {
    schemaVersion: 1,
    updatedAt: now,
    textHash: sha256HexSync(rawText ?? ''),
    imageHash: sha256HexSync(rawImage ?? ''),
    videoHash: sha256HexSync(rawVideo ?? ''),
  }
}

export function isLegacySyncStampMatching(
  stamp: LegacySyncStampV1 | null | undefined,
  rawText: string | null,
  rawImage: string | null,
  rawVideo: string | null,
): boolean {
  if (!stamp || stamp.schemaVersion !== 1) return false
  return (
    stamp.textHash === sha256HexSync(rawText ?? '') &&
    stamp.imageHash === sha256HexSync(rawImage ?? '') &&
    stamp.videoHash === sha256HexSync(rawVideo ?? '')
  )
}

interface NormalizedLegacyItem {
  modality: ModelModality
  legacyConfigId: string
  familyId: ProviderFamilyId
  region: ConnectionRegion
  adapterId: string
  name: string
  enabled: boolean
  modelId: string
  customModel?: string
  rawBaseURL: string
  normBase: string
  isOfficialBaseURL: boolean
  apiKey: string
  accountId?: string
  customHeaders?: Record<string, string>
  subscriptionRef?: string
  requestStyle?: RequestStyle
  localServiceKind?: LocalServiceKind
  extraConnectionFields?: Record<string, unknown>
  paramOverrides?: Record<string, unknown>
  modelMetaSnapshot?: Record<string, unknown>
  activationState?: { userConfigured?: boolean; autoEnabledBy?: string }
  isBlankOfficialPlaceholder: boolean
}

function extractExtraFields(connectionConfig: Record<string, unknown> | undefined): Record<string, unknown> | undefined {
  if (!connectionConfig) return undefined
  const reserved = new Set(['apiKey', 'baseURL', 'accountId', 'customHeaders', 'subscriptionRef', 'requestStyle', 'localServiceKind'])
  const extra: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(connectionConfig)) {
    if (!reserved.has(k) && v !== undefined) extra[k] = v
  }
  return Object.keys(extra).length > 0 ? extra : undefined
}

function normalizeLegacyItems(
  bundle: LegacyRecordsBundle,
  _textRegistry?: ITextAdapterRegistry,
): {
  items: NormalizedLegacyItem[]
  tombstones: { text: string[]; image: string[]; video: string[] }
} {
  const items: NormalizedLegacyItem[] = []
  const tombstones = { text: [] as string[], image: [] as string[], video: [] as string[] }

  for (const [key, raw] of Object.entries(bundle.textModels ?? {})) {
    if (raw === null) {
      tombstones.text.push(key)
      continue
    }
    if (!raw || typeof raw !== 'object') continue

    let cfg: StoredTextModelConfig | null = null
    if (isTextModelConfig(raw)) {
      cfg = raw as StoredTextModelConfig
    } else if (isLegacyConfig(raw)) {
      const legacy = raw as ModelConfig
      const providerId = legacy.provider === 'custom' ? 'openai-compatible' : (legacy.provider || 'openai-compatible')
      const modelId = legacy.defaultModel || 'custom-model'
      cfg = {
        id: key,
        name: legacy.name || key,
        enabled: Boolean(legacy.enabled),
        providerId,
        modelId,
        providerMeta: {
          id: providerId,
          name: providerId,
          requiresApiKey: providerId !== 'ollama' && providerId !== 'openai-compatible',
          defaultBaseURL: legacy.baseURL || '',
          supportsDynamicModels: true,
        },
        modelMeta: {
          id: modelId,
          name: modelId,
          providerId,
          capabilities: { supportsTools: false },
          parameterDefinitions: [],
        },
        connectionConfig: {
          ...(legacy.apiKey !== undefined ? { apiKey: legacy.apiKey } : {}),
          ...(legacy.baseURL !== undefined ? { baseURL: legacy.baseURL } : {}),
        },
        ...(legacy.llmParams && typeof legacy.llmParams === 'object' ? { paramOverrides: { ...legacy.llmParams } } : {}),
      }
    }
    if (!cfg) continue

    const legacyProviderId = cfg.providerId || cfg.providerMeta?.id || 'openai-compatible'
    const connCfg = cfg.connectionConfig ?? {}
    const rawBaseURL = typeof connCfg.baseURL === 'string' ? connCfg.baseURL.trim() : ''
    const localServiceKind = typeof connCfg.localServiceKind === 'string'
      ? connCfg.localServiceKind as LocalServiceKind
      : undefined
    const mapped = mapLegacyProviderToFamily('text', legacyProviderId, rawBaseURL, localServiceKind)
    const apiKey = typeof connCfg.apiKey === 'string' ? connCfg.apiKey : ''
    const accountId = typeof connCfg.accountId === 'string' ? connCfg.accountId : undefined
    const customHeaders = connCfg.customHeaders && typeof connCfg.customHeaders === 'object'
      ? { ...(connCfg.customHeaders as Record<string, string>) }
      : undefined
    const subscriptionRef = typeof connCfg.subscriptionRef === 'string' ? connCfg.subscriptionRef : undefined
    const requestStyle = (connCfg.requestStyle === 'responses' || connCfg.requestStyle === 'chat_completions')
      ? connCfg.requestStyle
      : undefined
    const normBase = normalizeBaseURLForFamily(mapped.familyId, mapped.region, 'text', rawBaseURL)
    const isOfficial = isOfficialBaseURLForFamily(mapped.familyId, mapped.region, 'text', rawBaseURL)
    const spec = getProviderFamilySpec(mapped.familyId)
    const extraFields = extractExtraFields(connCfg)
    const isBlankOfficialPlaceholder =
      spec.authKind === 'api-key' &&
      spec.requiresApiKey &&
      !apiKey.trim() &&
      !(accountId?.trim()) &&
      !customHeaders &&
      !extraFields &&
      isOfficial &&
      !cfg.enabled &&
      !cfg.activationState?.userConfigured

    const mergedParams = cfg.customParamOverrides
      ? { ...cfg.customParamOverrides, ...(cfg.paramOverrides ?? {}) }
      : cfg.paramOverrides ? { ...cfg.paramOverrides } : undefined

    items.push({
      modality: 'text',
      legacyConfigId: key,
      familyId: mapped.familyId,
      region: mapped.region,
      adapterId: mapped.adapterId,
      name: cfg.name || spec.name,
      enabled: Boolean(cfg.enabled),
      modelId: cfg.modelId || cfg.modelMeta?.id || 'custom-model',
      rawBaseURL,
      normBase,
      isOfficialBaseURL: isOfficial,
      apiKey,
      accountId,
      customHeaders,
      subscriptionRef,
      requestStyle,
      localServiceKind,
      extraConnectionFields: extraFields,
      paramOverrides: mergedParams,
      modelMetaSnapshot: cfg.modelMeta ? { ...cfg.modelMeta } as unknown as Record<string, unknown> : undefined,
      activationState: cfg.activationState ? { ...cfg.activationState } : undefined,
      isBlankOfficialPlaceholder,
    })
  }

  for (const [key, cfg] of Object.entries(bundle.imageModels ?? {})) {
    if (cfg === null) {
      tombstones.image.push(key)
      continue
    }
    if (!cfg || typeof cfg !== 'object') continue

    const connCfg = cfg.connectionConfig ?? {}
    const rawBaseURL = typeof connCfg.baseURL === 'string' ? connCfg.baseURL.trim() : ''
    const mapped = mapLegacyProviderToFamily('image', cfg.providerId, rawBaseURL)
    const apiKey = typeof connCfg.apiKey === 'string' ? connCfg.apiKey : ''
    const accountId = typeof connCfg.accountId === 'string' ? connCfg.accountId : undefined
    const normBase = normalizeBaseURLForFamily(mapped.familyId, mapped.region, 'image', rawBaseURL)
    const isOfficial = isOfficialBaseURLForFamily(mapped.familyId, mapped.region, 'image', rawBaseURL)
    const spec = getProviderFamilySpec(mapped.familyId)
    const extraFields = extractExtraFields(connCfg)
    const isBlankOfficialPlaceholder =
      spec.authKind === 'api-key' &&
      spec.requiresApiKey &&
      !apiKey.trim() &&
      !(accountId?.trim()) &&
      !extraFields &&
      isOfficial &&
      !cfg.enabled &&
      !cfg.activationState?.userConfigured

    const mergedParams = cfg.customParamOverrides
      ? { ...cfg.customParamOverrides, ...(cfg.paramOverrides ?? {}) }
      : cfg.paramOverrides ? { ...cfg.paramOverrides } : undefined

    items.push({
      modality: 'image',
      legacyConfigId: key,
      familyId: mapped.familyId,
      region: mapped.region,
      adapterId: mapped.adapterId,
      name: cfg.name || spec.name,
      enabled: Boolean(cfg.enabled),
      modelId: cfg.modelId || cfg.model?.id || '',
      rawBaseURL,
      normBase,
      isOfficialBaseURL: isOfficial,
      apiKey,
      accountId,
      extraConnectionFields: extraFields,
      paramOverrides: mergedParams,
      modelMetaSnapshot: cfg.model ? { ...cfg.model } as unknown as Record<string, unknown> : undefined,
      activationState: cfg.activationState ? { ...cfg.activationState } : undefined,
      isBlankOfficialPlaceholder,
    })
  }

  for (const cfg of bundle.videoModels ?? []) {
    if (!cfg || typeof cfg !== 'object') continue
    const rawBaseURL = (cfg.baseURL ?? '').trim()
    const mapped = mapLegacyProviderToFamily('video', cfg.providerId, rawBaseURL)
    const apiKey = (cfg.apiKey ?? '').trim()
    const normBase = normalizeBaseURLForFamily(mapped.familyId, mapped.region, 'video', rawBaseURL)
    const isOfficial = isOfficialBaseURLForFamily(mapped.familyId, mapped.region, 'video', rawBaseURL)
    const spec = getProviderFamilySpec(mapped.familyId)
    const isBlankOfficialPlaceholder =
      spec.authKind === 'api-key' &&
      spec.requiresApiKey &&
      !apiKey &&
      isOfficial &&
      !cfg.enabled

    items.push({
      modality: 'video',
      legacyConfigId: cfg.id,
      familyId: mapped.familyId,
      region: mapped.region,
      adapterId: mapped.adapterId,
      name: cfg.name || spec.name,
      enabled: Boolean(cfg.enabled),
      modelId: cfg.modelId,
      customModel: cfg.customModel,
      rawBaseURL,
      normBase,
      isOfficialBaseURL: isOfficial,
      apiKey,
      isBlankOfficialPlaceholder,
    })
  }

  return { items, tombstones }
}

function computeMergeKey(item: NormalizedLegacyItem): string {
  if (item.familyId === 'chatgpt-subscription') {
    return `chatgpt-subscription:${item.subscriptionRef || item.legacyConfigId}`
  }
  if (item.familyId === 'chrome-built-in') {
    return 'chrome-built-in:singleton'
  }
  const keyHash = item.apiKey.trim() ? sha256HexSync(item.apiKey.trim()) : ''
  const acct = (item.accountId ?? '').trim()
  const headersHash = item.customHeaders && Object.keys(item.customHeaders).length > 0
    ? sha256HexSync(canonicalJson(item.customHeaders))
    : ''
  const extraHash = item.extraConnectionFields && Object.keys(item.extraConnectionFields).length > 0
    ? sha256HexSync(canonicalJson(item.extraConnectionFields))
    : ''
  const localKind = item.localServiceKind ?? ''
  const reqStyle = item.familyId === 'openai-compatible' || item.familyId === 'local-gateway'
    ? (item.requestStyle ?? '')
    : ''
  return [
    item.familyId,
    item.region,
    item.normBase,
    keyHash,
    acct,
    headersHash,
    extraHash,
    localKind,
    reqStyle,
  ].join('|')
}

function buildConnectionId(
  familyId: ProviderFamilyId,
  region: ConnectionRegion,
  indexInFamily: number,
  subscriptionRef?: string,
): string {
  if (familyId === 'chatgpt-subscription' && subscriptionRef) {
    return `chatgpt-subscription:${subscriptionRef}`
  }
  if (familyId === 'chrome-built-in') {
    return 'conn_chrome_built_in'
  }
  const regionSuffix = region === 'default' ? '' : `_${region}`
  const base = `conn_${familyId.replace(/[^a-z0-9]/gi, '_')}${regionSuffix}`
  return indexInFamily === 0 ? base : `${base}_${indexInFamily + 1}`
}

function buildConnectionDisplayName(
  familyId: ProviderFamilyId,
  region: ConnectionRegion,
  indexInFamily: number,
  groupItems: NormalizedLegacyItem[],
): string {
  const spec = getProviderFamilySpec(familyId)
  if (familyId === 'openai-compatible' || familyId === 'local-gateway') {
    const firstCustomName = groupItems.find((i) => i.name && i.name !== spec.name)?.name
    if (firstCustomName) return firstCustomName
  }
  let baseName = spec.name
  if (familyId === 'minimax') {
    baseName = region === 'cn' ? 'MiniMax (CN)' : 'MiniMax (Global)'
  }
  return indexInFamily === 0 ? baseName : `${baseName} (${indexInFamily + 1})`
}

export function migrateLegacyRecordsToStore(params: {
  textModels: Record<string, StoredTextModelConfig | Record<string, unknown> | null>
  imageModels: Record<string, ImageModelConfig | null>
  videoModels: VideoModelConfig[] | null
  textRegistry?: ITextAdapterRegistry
  imageRegistry?: IImageAdapterRegistry
  now?: number
}): MigrationResult {
  const now = params.now ?? Date.now()
  const { items, tombstones } = normalizeLegacyItems(
    {
      textModels: params.textModels,
      imageModels: params.imageModels,
      videoModels: params.videoModels,
    },
    params.textRegistry,
  )

  // Step 1: Group non-blank items by deterministic mergeKey
  const groups = new Map<string, NormalizedLegacyItem[]>()
  const blankPlaceholders: NormalizedLegacyItem[] = []

  for (const item of items) {
    if (item.isBlankOfficialPlaceholder) {
      blankPlaceholders.push(item)
      continue
    }
    const key = computeMergeKey(item)
    const list = groups.get(key)
    if (list) list.push(item)
    else groups.set(key, [item])
  }

  // Step 2 (Decision D2b): Attach blank official placeholders into an existing configured
  // official connection of the same (familyId, region), keeping them disabled; otherwise group together.
  for (const placeholder of blankPlaceholders) {
    let targetGroup: NormalizedLegacyItem[] | undefined
    for (const candidate of groups.values()) {
      const sample = candidate[0]
      if (
        sample.familyId === placeholder.familyId &&
        sample.region === placeholder.region &&
        sample.isOfficialBaseURL &&
        sample.apiKey.trim() !== '' &&
        !sample.customHeaders
      ) {
        targetGroup = candidate
        break
      }
    }
    if (targetGroup) {
      targetGroup.push(placeholder)
    } else {
      const key = computeMergeKey(placeholder)
      const list = groups.get(key)
      if (list) list.push(placeholder)
      else groups.set(key, [placeholder])
    }
  }

  const connections: Record<string, ProviderConnection | null> = {}
  const legacyIndex: Record<string, LegacyRefMapping> = {}
  const familyCounters = new Map<string, number>()

  let mergedConnections = 0
  let splitConnections = 0
  const familyTotalGroups = new Map<string, number>()
  for (const groupItems of groups.values()) {
    const fKey = `${groupItems[0].familyId}:${groupItems[0].region}`
    familyTotalGroups.set(fKey, (familyTotalGroups.get(fKey) ?? 0) + 1)
  }

  for (const groupItems of groups.values()) {
    // Primary item prefers configured (non-blank) item
    const primary = groupItems.find((i) => !i.isBlankOfficialPlaceholder) ?? groupItems[0]
    const fKey = `${primary.familyId}:${primary.region}`
    const idx = familyCounters.get(fKey) ?? 0
    familyCounters.set(fKey, idx + 1)

    const modalitiesInGroup = new Set(groupItems.map((i) => i.modality))
    if (modalitiesInGroup.size > 1 || groupItems.length > 1) {
      mergedConnections += 1
    }
    if ((familyTotalGroups.get(fKey) ?? 0) > 1) {
      splitConnections += 1
    }

    const connId = buildConnectionId(primary.familyId, primary.region, idx, primary.subscriptionRef)
    const spec = getProviderFamilySpec(primary.familyId)

    // Determine shared baseURL: undefined if official default so each modality derives its own official path
    const sharedBaseURL = primary.isOfficialBaseURL
      ? undefined
      : (primary.rawBaseURL || undefined)

    const auth: ProviderConnection['auth'] = {
      ...(primary.extraConnectionFields ?? {}),
    }
    if (primary.subscriptionRef) auth.subscriptionRef = primary.subscriptionRef
    if (primary.apiKey !== '' || spec.requiresApiKey) auth.apiKey = primary.apiKey
    if (primary.accountId !== undefined) auth.accountId = primary.accountId
    if (primary.customHeaders) auth.customHeaders = { ...primary.customHeaders }

    const capabilities: ProviderConnection['capabilities'] = {}
    const anyEnabled = groupItems.some((i) => i.enabled)
    const anyUserConfigured = groupItems.some((i) => i.activationState?.userConfigured)
    const autoEnabledBy = groupItems.find((i) => i.activationState?.autoEnabledBy)?.activationState?.autoEnabledBy

    for (const modality of ['text', 'image', 'video'] as const) {
      const modItems = groupItems.filter((i) => i.modality === modality)
      if (modItems.length === 0) continue

      const firstMod = modItems[0]
      const modAnyEnabled = modItems.some((i) => i.enabled)
      const entries: EnabledModelEntry[] = modItems.map((item) => ({
        legacyConfigId: item.legacyConfigId,
        modelId: item.modelId,
        displayName: item.name,
        ...(item.customModel ? { customModel: item.customModel } : {}),
        enabled: item.enabled,
        ...(item.paramOverrides && Object.keys(item.paramOverrides).length > 0
          ? { paramOverrides: { ...item.paramOverrides } }
          : {}),
        ...(item.modelMetaSnapshot ? { modelMetaSnapshot: item.modelMetaSnapshot } : {}),
        ...(item.activationState ? { activationState: item.activationState } : {}),
      }))

      // If blank placeholder was merged into a configured connection, keep its own apiKey override empty
      // ONLY if we need exact blank roundtrip? Wait: if it was disabled & untouched, keeping override
      // undefined lets it inherit connection key once enabled, while staying disabled now!
      // However, if a blank placeholder is merged into a configured connection, compiling it back
      // would expose the shared apiKey on the disabled legacy entry. To keep strict round-trip
      // invariants (and allow enabling immediately when user toggles it on), let's record override
      // only when rawBaseURL/apiKey actually differs on a configured entry.
      const override: ModalityCapability['override'] = {}
      const configuredModItem = modItems.find((i) => !i.isBlankOfficialPlaceholder)
      if (configuredModItem) {
        if (!configuredModItem.isOfficialBaseURL && sharedBaseURL && normalizeUrlString(configuredModItem.rawBaseURL) !== normalizeUrlString(sharedBaseURL)) {
          override.baseURL = configuredModItem.rawBaseURL
        }
        if (configuredModItem.requestStyle) {
          override.requestStyle = configuredModItem.requestStyle
        }
      }

      const cap: ModalityCapability = {
        modality,
        enabled: modAnyEnabled || !anyEnabled,
        adapterId: firstMod.adapterId,
        ...(Object.keys(override).length > 0 ? { override } : {}),
        models: entries,
        defaultModelId: (modItems.find((i) => i.enabled) ?? firstMod).modelId,
        ...(firstMod.localServiceKind || firstMod.requestStyle
          ? {
            meta: {
              ...(firstMod.localServiceKind ? { localServiceKind: firstMod.localServiceKind } : {}),
              ...(firstMod.requestStyle ? { requestStyle: firstMod.requestStyle } : {}),
            },
          }
          : {}),
      }

      if (modality === 'text') capabilities.text = cap as ModalityCapability<'text'>
      if (modality === 'image') capabilities.image = cap as ModalityCapability<'image'>
      if (modality === 'video') capabilities.video = cap as ModalityCapability<'video'>

      for (const item of modItems) {
        legacyIndex[item.legacyConfigId] = {
          connectionId: connId,
          modality,
          modelId: item.modelId,
        }
      }
    }

    connections[connId] = {
      id: connId,
      familyId: primary.familyId,
      name: buildConnectionDisplayName(primary.familyId, primary.region, idx, groupItems),
      enabled: anyEnabled,
      region: primary.region,
      ...(sharedBaseURL ? { baseURL: sharedBaseURL } : {}),
      authKind: spec.authKind,
      auth,
      activationState: {
        source: 'migrated',
        ...(anyUserConfigured ? { userConfigured: true } : {}),
        ...(autoEnabledBy ? { autoEnabledBy } : {}),
      },
      capabilities,
      createdAt: now,
      updatedAt: now,
    }
  }

  const report: ProviderMigrationSummary = {
    mergedConnections,
    splitConnections,
    legacyEntriesMapped: Object.keys(legacyIndex).length,
  }

  const store: ProviderConnectionsStoreV1 = {
    schemaVersion: 1,
    connections,
    legacyIndex,
    legacyTombstones: tombstones,
    migration: {
      fromLegacyVersion: 0,
      migratedAt: now,
      reportSummary: report,
    },
  }

  return { store, report }
}

export function verifyMigrationInvariants(
  legacy: LegacyRecordsBundle,
  store: ProviderConnectionsStoreV1,
  textRegistry?: ITextAdapterRegistry,
  imageRegistry?: IImageAdapterRegistry,
): InvariantCheckResult {
  const errors: string[] = []
  const { items, tombstones } = normalizeLegacyItems(legacy, textRegistry)

  for (const id of tombstones.text) {
    if (!store.legacyTombstones.text.includes(id)) {
      errors.push(`Missing text tombstone: ${id}`)
    }
  }
  for (const id of tombstones.image) {
    if (!store.legacyTombstones.image.includes(id)) {
      errors.push(`Missing image tombstone: ${id}`)
    }
  }

  for (const item of items) {
    const mapping = store.legacyIndex[item.legacyConfigId]
    if (!mapping) {
      errors.push(`Missing legacyIndex mapping for ${item.modality}:${item.legacyConfigId}`)
      continue
    }
    const conn = store.connections[mapping.connectionId]
    if (!conn) {
      errors.push(`Dangling connectionId ${mapping.connectionId} for ${item.legacyConfigId}`)
      continue
    }
    const cap = conn.capabilities[item.modality]
    const entry = cap?.models.find((m) => m.legacyConfigId === item.legacyConfigId)
    if (!cap || !entry) {
      errors.push(`Missing capability/entry for ${item.modality}:${item.legacyConfigId}`)
      continue
    }

    if (item.modality === 'text') {
      const compiled = compileTextModelConfig(conn, cap as ModalityCapability<'text'>, entry, textRegistry)
      if (compiled.id !== item.legacyConfigId) errors.push(`Text id mismatch: ${item.legacyConfigId}`)
      if (compiled.providerId !== item.adapterId) errors.push(`Text providerId mismatch: ${item.legacyConfigId}`)
      if (compiled.modelId !== item.modelId) errors.push(`Text modelId mismatch: ${item.legacyConfigId}`)
      if (compiled.enabled !== item.enabled) errors.push(`Text enabled mismatch: ${item.legacyConfigId}`)
      if (!item.isBlankOfficialPlaceholder && (compiled.connectionConfig.apiKey ?? '') !== item.apiKey) {
        errors.push(`Text apiKey mismatch: ${item.legacyConfigId}`)
      }
      if (!item.isOfficialBaseURL && normalizeUrlString(compiled.connectionConfig.baseURL) !== normalizeUrlString(item.rawBaseURL)) {
        errors.push(`Text baseURL mismatch: ${item.legacyConfigId}`)
      }
      if (canonicalJson(compiled.paramOverrides ?? {}) !== canonicalJson(item.paramOverrides ?? {})) {
        errors.push(`Text paramOverrides mismatch: ${item.legacyConfigId}`)
      }
    } else if (item.modality === 'image') {
      const compiled = compileImageModelConfig(conn, cap as ModalityCapability<'image'>, entry, imageRegistry)
      if (compiled.id !== item.legacyConfigId) errors.push(`Image id mismatch: ${item.legacyConfigId}`)
      if (compiled.providerId !== item.adapterId) errors.push(`Image providerId mismatch: ${item.legacyConfigId}`)
      if (compiled.modelId !== item.modelId) errors.push(`Image modelId mismatch: ${item.legacyConfigId}`)
      if (compiled.enabled !== item.enabled) errors.push(`Image enabled mismatch: ${item.legacyConfigId}`)
      if (!item.isBlankOfficialPlaceholder && (compiled.connectionConfig?.apiKey ?? '') !== item.apiKey) {
        errors.push(`Image apiKey mismatch: ${item.legacyConfigId}`)
      }
      if (!item.isOfficialBaseURL && normalizeUrlString(compiled.connectionConfig?.baseURL) !== normalizeUrlString(item.rawBaseURL)) {
        errors.push(`Image baseURL mismatch: ${item.legacyConfigId}`)
      }
      if (canonicalJson(compiled.paramOverrides ?? {}) !== canonicalJson(item.paramOverrides ?? {})) {
        errors.push(`Image paramOverrides mismatch: ${item.legacyConfigId}`)
      }
    } else if (item.modality === 'video') {
      const compiled = compileVideoModelConfig(conn, cap as ModalityCapability<'video'>, entry)
      if (compiled.id !== item.legacyConfigId) errors.push(`Video id mismatch: ${item.legacyConfigId}`)
      if (compiled.providerId !== item.adapterId) errors.push(`Video providerId mismatch: ${item.legacyConfigId}`)
      if (compiled.modelId !== item.modelId) errors.push(`Video modelId mismatch: ${item.legacyConfigId}`)
      if ((compiled.customModel ?? '') !== (item.customModel ?? '')) errors.push(`Video customModel mismatch: ${item.legacyConfigId}`)
      if (compiled.enabled !== item.enabled) errors.push(`Video enabled mismatch: ${item.legacyConfigId}`)
      if (!item.isBlankOfficialPlaceholder && compiled.apiKey !== item.apiKey) {
        errors.push(`Video apiKey mismatch: ${item.legacyConfigId}`)
      }
      if (normalizeUrlString(compiled.baseURL) !== normalizeUrlString(item.rawBaseURL)) {
        errors.push(`Video baseURL mismatch: ${item.legacyConfigId}`)
      }
    }
  }

  return { ok: errors.length === 0, errors }
}

/**
 * Rebuild legacyIndex from connections to guarantee consistency after any edit/reconcile.
 */
export function rebuildLegacyIndex(store: ProviderConnectionsStoreV1): ProviderConnectionsStoreV1 {
  const legacyIndex: Record<string, LegacyRefMapping> = {}
  for (const conn of Object.values(store.connections)) {
    if (!conn) continue
    for (const modality of ['text', 'image', 'video'] as const) {
      const cap = conn.capabilities[modality]
      if (!cap) continue
      for (const entry of cap.models) {
        legacyIndex[entry.legacyConfigId] = {
          connectionId: conn.id,
          modality,
          modelId: entry.modelId,
        }
      }
    }
  }
  return { ...store, legacyIndex }
}

/**
 * Reconciles external changes made directly to legacy KV keys (e.g., by an older app version
 * or legacy MCP client) back into ProviderConnectionsStoreV1 while preserving untouched connections.
 */
export function reconcileLegacyChangesIntoStore(params: {
  existingStore: ProviderConnectionsStoreV1
  previousStamp: LegacySyncStampV1 | null
  rawText: string | null
  rawImage: string | null
  rawVideo: string | null
  textRegistry?: ITextAdapterRegistry
  imageRegistry?: IImageAdapterRegistry
  now?: number
}): { store: ProviderConnectionsStoreV1; changed: boolean } {
  const currentStamp = computeLegacySyncStamp(params.rawText, params.rawImage, params.rawVideo, params.now)
  const textChanged = !params.previousStamp || params.previousStamp.textHash !== currentStamp.textHash
  const imageChanged = !params.previousStamp || params.previousStamp.imageHash !== currentStamp.imageHash
  const videoChanged = !params.previousStamp || params.previousStamp.videoHash !== currentStamp.videoHash

  if (!textChanged && !imageChanged && !videoChanged) {
    return { store: params.existingStore, changed: false }
  }

  const parsedText = params.rawText ? safeParseRecord(params.rawText) : {}
  const parsedImage = params.rawImage ? safeParseRecord(params.rawImage) : {}
  const parsedVideo = params.rawVideo ? safeParseVideoList(params.rawVideo) : null

  const migrated = migrateLegacyRecordsToStore({
    textModels: parsedText as Record<string, StoredTextModelConfig | Record<string, unknown> | null>,
    imageModels: parsedImage as Record<string, ImageModelConfig | null>,
    videoModels: parsedVideo,
    textRegistry: params.textRegistry,
    imageRegistry: params.imageRegistry,
    now: params.now,
  })

  // Preserve custom connection names and timestamps where legacyConfigId membership matches
  const existingNameByLegacyId = new Map<string, { name: string; createdAt: number }>()
  for (const conn of Object.values(params.existingStore.connections)) {
    if (!conn) continue
    for (const modality of ['text', 'image', 'video'] as const) {
      for (const entry of conn.capabilities[modality]?.models ?? []) {
        existingNameByLegacyId.set(entry.legacyConfigId, { name: conn.name, createdAt: conn.createdAt })
      }
    }
  }

  for (const conn of Object.values(migrated.store.connections)) {
    if (!conn) continue
    for (const modality of ['text', 'image', 'video'] as const) {
      const firstEntry = conn.capabilities[modality]?.models[0]
      if (firstEntry && existingNameByLegacyId.has(firstEntry.legacyConfigId)) {
        const prev = existingNameByLegacyId.get(firstEntry.legacyConfigId)!
        conn.name = prev.name
        conn.createdAt = prev.createdAt
        break
      }
    }
  }

  return { store: rebuildLegacyIndex(migrated.store), changed: true }
}

function safeParseRecord(raw: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed as Record<string, unknown>
      : {}
  } catch {
    return {}
  }
}

function safeParseVideoList(raw: string): VideoModelConfig[] | null {
  try {
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed as VideoModelConfig[] : null
  } catch {
    return null
  }
}
