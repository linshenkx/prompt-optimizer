import { z } from 'zod'
import type { IImportExportable } from '../../interfaces/import-export'
import type { LocalServiceKind } from '../llm/local-discovery'
import type { SubscriptionModel } from '../llm/adapters/chatgpt-subscription-adapter'
import type { ImageResult } from '../image/types'

export const PROVIDER_CONNECTIONS_STORAGE_KEY = 'provider-connections/v1'
export const PROVIDER_CONNECTIONS_SYNC_STAMP_KEY = 'provider-connections/sync-stamp/v1'
export const PROVIDER_CONNECTIONS_LEGACY_SNAPSHOT_KEY = 'provider-connections/legacy-snapshot-v0'

export const MODEL_MODALITIES = ['text', 'image', 'video'] as const
export type ModelModality = (typeof MODEL_MODALITIES)[number]

export const PROVIDER_FAMILY_IDS = [
  'openai',
  'anthropic',
  'gemini',
  'deepseek',
  'zhipu',
  'grok',
  'dashscope',
  'siliconflow',
  'openrouter',
  'fal',
  'cloudflare',
  'modelscope',
  'volcengine-ark',
  'byteplus',
  'minimax',
  'xiaomi-mimo-token-plan',
  'ollama',
  'magpie',
  'local-gateway',
  'chrome-built-in',
  'chatgpt-subscription',
  'openai-compatible',
] as const

export type ProviderFamilyId = (typeof PROVIDER_FAMILY_IDS)[number]

export const CONNECTION_AUTH_KINDS = [
  'api-key',
  'none',
  'oauth-subscription',
  'browser-builtin',
] as const
export type ConnectionAuthKind = (typeof CONNECTION_AUTH_KINDS)[number]

export const CONNECTION_REGIONS = ['default', 'cn', 'intl'] as const
export type ConnectionRegion = (typeof CONNECTION_REGIONS)[number]

export type RequestStyle = 'chat_completions' | 'responses'

export interface ProviderConnectionSecrets {
  apiKey?: string
  accountId?: string
  customHeaders?: Record<string, string>
  subscriptionRef?: string
  [key: string]: unknown
}

export interface ModalityEndpointOverride {
  apiKey?: string
  baseURL?: string
  accountId?: string
  requestStyle?: RequestStyle
  customHeaders?: Record<string, string>
  [key: string]: unknown
}

export interface EnabledModelEntry {
  /** Stable alias pointing to legacy configId / modelKey for 100% compatibility */
  legacyConfigId: string
  modelId: string
  displayName?: string
  /** Video wire model override (e.g. custom endpoint ID) */
  customModel?: string
  enabled: boolean
  paramOverrides?: Record<string, unknown>
  /** Cached model metadata snapshot for dynamic/custom models */
  modelMetaSnapshot?: Record<string, unknown>
  /** Preserves legacy per-entry activationState (e.g. Chrome Built-in or untouched factory defaults) */
  activationState?: {
    userConfigured?: boolean
    autoEnabledBy?: string
  }
}

export interface ModalityCapability<M extends ModelModality = ModelModality> {
  modality?: M
  enabled: boolean
  /** Underlying adapter ID in the modality registry (e.g. volcengine-ark: image='seedream', video='ark') */
  adapterId: string
  override?: ModalityEndpointOverride
  models: EnabledModelEntry[]
  defaultModelId?: string
  meta?: {
    requestStyle?: RequestStyle
    localServiceKind?: LocalServiceKind
    corsRestricted?: boolean
  }
}

export interface ProviderConnection {
  id: string
  familyId: ProviderFamilyId
  name: string
  enabled: boolean
  region: ConnectionRegion
  /** Blank/undefined means official default endpoint for familyId + region */
  baseURL?: string
  authKind: ConnectionAuthKind
  auth: ProviderConnectionSecrets
  activationState?: {
    userConfigured?: boolean
    autoEnabledBy?: string
    source?: 'builtin' | 'env' | 'user' | 'local-discovery' | 'oauth' | 'migrated'
    envSeedKeys?: string[]
  }
  capabilities: {
    text?: ModalityCapability<'text'>
    image?: ModalityCapability<'image'>
    video?: ModalityCapability<'video'>
  }
  legacyTombstones?: Partial<Record<ModelModality, string[]>>
  createdAt: number
  updatedAt: number
}

export interface LegacyRefMapping {
  connectionId: string
  modality: ModelModality
  modelId: string
}

export interface ProviderMigrationSummary {
  mergedConnections: number
  splitConnections: number
  legacyEntriesMapped: number
}

export interface ProviderConnectionsStoreV1 {
  schemaVersion: 1
  connections: Record<string, ProviderConnection | null>
  legacyIndex: Record<string, LegacyRefMapping>
  /** Legacy deletion tombstones preserved per modality so env defaults do not resurrect */
  legacyTombstones: {
    text: string[]
    image: string[]
    video: string[]
  }
  deletedEnvSeeds?: string[]
  migration?: {
    fromLegacyVersion: 0
    migratedAt: number
    reportSummary: ProviderMigrationSummary
  }
}

export interface LegacySyncStampV1 {
  schemaVersion: 1
  updatedAt: number
  textHash: string
  imageHash: string
  videoHash: string
}

export interface ProviderFamilySpec {
  id: ProviderFamilyId
  name: string
  supportedModalities: readonly ModelModality[]
  regions: readonly ConnectionRegion[]
  defaultRegion: ConnectionRegion
  authKind: ConnectionAuthKind
  requiresApiKey: boolean
  requiredAuthFields: readonly string[]
  optionalAuthFields: readonly string[]
  apiKeyUrl?: string | Partial<Record<ConnectionRegion, string>>
  corsRestricted?: Partial<Record<ModelModality, boolean>>
  adapterIds: Partial<Record<ModelModality, string>>
  /** Default display/official baseURLs per region & modality */
  defaultBaseURLs: Partial<Record<ConnectionRegion, Partial<Record<ModelModality, string>>>>
  /** Additional official URLs accepted during normalization (e.g. minimax CN api.minimaxi.com) */
  acceptedOfficialBaseURLs?: Partial<Record<ConnectionRegion, Partial<Record<ModelModality, readonly string[]>>>>
  supportsCustomHeaders?: boolean
  supportsDynamicModels?: Partial<Record<ModelModality, boolean>>
  supportsRequestStyle?: boolean
  desktopOnly?: boolean
  singleton?: boolean
}

export interface ResolvedEffectiveEndpoint {
  baseURL: string
  apiKey: string
  accountId?: string
  requestStyle?: RequestStyle
  customHeaders?: Record<string, string>
  subscriptionRef?: string
  isOfficialBaseURL: boolean
  extraConnectionFields?: Record<string, unknown>
}

export interface ModalityProbeStatus {
  modality: ModelModality
  ok: boolean
  latencyMs: number
  error?: string
  errorCode?: string
  imagePreview?: ImageResult
}

export interface ConnectionProbeResult {
  ok: boolean
  probeMode: 'models-list' | 'modality-fallback' | 'single-modality'
  latencyMs: number
  discoveredModelCount?: number
  error?: string
  errorCode?: string
  perModalityStatus?: ModalityProbeStatus[]
}

export interface IProviderConnectionManager extends IImportExportable {
  ensureInitialized(): Promise<void>
  isInitialized(): Promise<boolean>
  listConnections(): Promise<ProviderConnection[]>
  getConnection(id: string): Promise<ProviderConnection | undefined>
  saveConnection(connection: ProviderConnection): Promise<ProviderConnection>
  deleteConnection(id: string): Promise<void>
  setConnectionEnabled(id: string, enabled: boolean): Promise<void>
  cloneConnection(id: string, nextName?: string): Promise<ProviderConnection>
  resolveLegacyRef(modality: ModelModality, legacyConfigId: string): Promise<{
    connection: ProviderConnection
    capability: ModalityCapability
    entry: EnabledModelEntry
  } | undefined>
  syncSubscriptionConnection(ref: string | null, catalog: SubscriptionModel[]): Promise<void>
  reconcileFromLegacyStorage(): Promise<boolean>
  exportStoreSnapshot(): Promise<ProviderConnectionsStoreV1>
  importStoreSnapshot(snapshot: unknown): Promise<void>
}

// === Runtime Zod validation schemas ===

const requestStyleSchema = z.enum(['chat_completions', 'responses'])

const enabledModelEntrySchema = z.object({
  legacyConfigId: z.string().trim().min(1),
  modelId: z.string().trim().min(1),
  displayName: z.string().optional(),
  customModel: z.string().trim().min(1).optional(),
  enabled: z.boolean(),
  paramOverrides: z.record(z.string(), z.unknown()).optional(),
  modelMetaSnapshot: z.record(z.string(), z.unknown()).optional(),
  activationState: z.object({
    userConfigured: z.boolean().optional(),
    autoEnabledBy: z.string().optional(),
  }).optional(),
})

const modalityOverrideSchema = z.object({
  apiKey: z.string().optional(),
  baseURL: z.string().optional(),
  accountId: z.string().optional(),
  requestStyle: requestStyleSchema.optional(),
  customHeaders: z.record(z.string(), z.string()).optional(),
}).passthrough()

const modalityCapabilitySchemaFor = <M extends ModelModality>(modality: M) => z.object({
  modality: z.literal(modality).optional(),
  enabled: z.boolean(),
  adapterId: z.string().trim().min(1),
  override: modalityOverrideSchema.optional(),
  models: z.array(enabledModelEntrySchema),
  defaultModelId: z.string().optional(),
  meta: z.object({
    requestStyle: requestStyleSchema.optional(),
    localServiceKind: z.enum([
      'ollama',
      'magpie',
      'lmstudio',
      'cc-switch',
      'cliproxyapi',
      'litellm',
      'llamacpp',
    ]).optional(),
    corsRestricted: z.boolean().optional(),
  }).optional(),
})

export const providerConnectionSchema = z.object({
  id: z.string().trim().min(1),
  familyId: z.enum(PROVIDER_FAMILY_IDS),
  name: z.string().trim().min(1),
  enabled: z.boolean(),
  region: z.enum(CONNECTION_REGIONS),
  baseURL: z.string().optional(),
  authKind: z.enum(CONNECTION_AUTH_KINDS),
  auth: z.object({
    apiKey: z.string().optional(),
    accountId: z.string().optional(),
    customHeaders: z.record(z.string(), z.string()).optional(),
    subscriptionRef: z.string().optional(),
  }).passthrough(),
  activationState: z.object({
    userConfigured: z.boolean().optional(),
    autoEnabledBy: z.string().optional(),
    source: z.enum(['builtin', 'env', 'user', 'local-discovery', 'oauth', 'migrated']).optional(),
    envSeedKeys: z.array(z.string()).optional(),
  }).optional(),
  capabilities: z.object({
    text: modalityCapabilitySchemaFor('text').optional(),
    image: modalityCapabilitySchemaFor('image').optional(),
    video: modalityCapabilitySchemaFor('video').optional(),
  }),
  legacyTombstones: z.object({
    text: z.array(z.string()).optional(),
    image: z.array(z.string()).optional(),
    video: z.array(z.string()).optional(),
  }).optional(),
  createdAt: z.number().finite(),
  updatedAt: z.number().finite(),
})

export const providerConnectionsStoreV1Schema = z.object({
  schemaVersion: z.literal(1),
  connections: z.record(z.string(), providerConnectionSchema.nullable()),
  legacyIndex: z.record(z.string(), z.object({
    connectionId: z.string().min(1),
    modality: z.enum(MODEL_MODALITIES),
    modelId: z.string().min(1),
  })),
  legacyTombstones: z.object({
    text: z.array(z.string()),
    image: z.array(z.string()),
    video: z.array(z.string()),
  }),
  deletedEnvSeeds: z.array(z.string()).optional(),
  migration: z.object({
    fromLegacyVersion: z.literal(0),
    migratedAt: z.number().finite(),
    reportSummary: z.object({
      mergedConnections: z.number().int().nonnegative(),
      splitConnections: z.number().int().nonnegative(),
      legacyEntriesMapped: z.number().int().nonnegative(),
    }),
  }).optional(),
})
