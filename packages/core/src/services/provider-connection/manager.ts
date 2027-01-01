import { CORE_SERVICE_KEYS, VIDEO_CREATE_SESSION_KEY } from '../../constants/storage-keys'
import type { IStorageProvider } from '../storage/types'
import { StorageAdapter } from '../storage/adapter'
import { commitMultiKeyWrites, type MultiKeyWrite } from '../storage/multi-key-commit'
import type { ITextAdapterRegistry } from '../llm/types'
import type { IImageAdapterRegistry, ImageModelConfig } from '../image/types'
import type { StoredTextModelConfig } from '../model/types'
import {
  CHATGPT_SUBSCRIPTION_PROVIDER,
  subscriptionConnectionId,
  subscriptionModelMetadata,
  type SubscriptionModel,
} from '../llm/adapters/chatgpt-subscription-adapter'
import { VIDEO_MODEL_PREFERENCE, type VideoModelConfig } from '../video-model/manager'
import type { VideoRun } from '../video/session'
import {
  compileStoreProjections,
  compileVideoModelConfig,
} from './compiler'
import {
  computeLegacySyncStamp,
  isLegacySyncStampMatching,
  migrateLegacyRecordsToStore,
  rebuildLegacyIndex,
  reconcileLegacyChangesIntoStore,
  verifyMigrationInvariants,
} from './migration'
import {
  PROVIDER_CONNECTIONS_LEGACY_SNAPSHOT_KEY,
  PROVIDER_CONNECTIONS_STORAGE_KEY,
  PROVIDER_CONNECTIONS_SYNC_STAMP_KEY,
  providerConnectionSchema,
  providerConnectionsStoreV1Schema,
  type EnabledModelEntry,
  type IProviderConnectionManager,
  type LegacySyncStampV1,
  type ModalityCapability,
  type ModelModality,
  type ProviderConnection,
  type ProviderConnectionsStoreV1,
} from './types'

const VIDEO_PREF_STORAGE_KEY = `pref:${VIDEO_MODEL_PREFERENCE}`
const VIDEO_SESSION_STORAGE_KEY = `pref:${VIDEO_CREATE_SESSION_KEY}`

interface TransactionalStorage extends IStorageProvider {
  withWriteTransaction?<T>(modifier: (tx: {
    getItem(key: string): string | null
    setItem(key: string, value: string): void
    removeItem(key: string): void
  }) => T): Promise<T>
}

export interface ProviderConnectionManagerOptions {
  textRegistry?: ITextAdapterRegistry
  imageRegistry?: IImageAdapterRegistry
  /** Keep legacy KV keys synchronized as shadow projections (Decision D1b, default true) */
  syncLegacyProjections?: boolean
}

function safeParseJson<T>(raw: string | null): T | null {
  if (!raw) return null
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

function emptyStore(): ProviderConnectionsStoreV1 {
  return {
    schemaVersion: 1,
    connections: {},
    legacyIndex: {},
    legacyTombstones: { text: [], image: [], video: [] },
  }
}

function sameVideoTaskEndpoint(a: VideoModelConfig, b: VideoModelConfig): boolean {
  return (
    a.baseURL === b.baseURL &&
    a.providerId === b.providerId &&
    a.modelId === b.modelId &&
    (a.customModel ?? '') === (b.customModel ?? '') &&
    a.apiKey === b.apiKey
  )
}

export class ProviderConnectionManager implements IProviderConnectionManager {
  private readonly rawStorage: TransactionalStorage
  private readonly storage: IStorageProvider
  private readonly textRegistry?: ITextAdapterRegistry
  private readonly imageRegistry?: IImageAdapterRegistry
  private readonly syncLegacyProjections: boolean
  private initPromise: Promise<void> | null = null
  private activeSubscriptionId?: string

  constructor(
    storageProvider: IStorageProvider,
    options: ProviderConnectionManagerOptions = {},
  ) {
    this.rawStorage = storageProvider as TransactionalStorage
    this.storage = new StorageAdapter(storageProvider)
    this.textRegistry = options.textRegistry
    this.imageRegistry = options.imageRegistry
    this.syncLegacyProjections = options.syncLegacyProjections ?? true
  }

  public async ensureInitialized(): Promise<void> {
    if (!this.initPromise) {
      this.initPromise = this.initializeInternal().catch((error) => {
        this.initPromise = null
        throw error
      })
    }
    return this.initPromise
  }

  public async isInitialized(): Promise<boolean> {
    const raw = await this.storage.getItem(PROVIDER_CONNECTIONS_STORAGE_KEY)
    return !!raw
  }

  private async initializeInternal(): Promise<void> {
    await this.reconcileOrMigrate()
  }

  /**
   * Ensures `provider-connections/v1` exists and matches legacy KV keys.
   * Returns true if a migration or legacy reconciliation occurred.
   */
  public async reconcileFromLegacyStorage(): Promise<boolean> {
    return this.reconcileOrMigrate()
  }

  private async reconcileOrMigrate(): Promise<boolean> {
    if (typeof this.rawStorage.withWriteTransaction === 'function') {
      return this.rawStorage.withWriteTransaction((tx) => {
        const rawStore = tx.getItem(PROVIDER_CONNECTIONS_STORAGE_KEY)
        const rawStamp = tx.getItem(PROVIDER_CONNECTIONS_SYNC_STAMP_KEY)
        const rawText = tx.getItem(CORE_SERVICE_KEYS.MODELS)
        const rawImage = tx.getItem(CORE_SERVICE_KEYS.IMAGE_MODELS)
        const rawVideo = tx.getItem(VIDEO_PREF_STORAGE_KEY)

        const parsedStamp = safeParseJson<LegacySyncStampV1>(rawStamp)
        const parsedStore = safeParseJson<unknown>(rawStore)
        const validStore = parsedStore ? providerConnectionsStoreV1Schema.safeParse(parsedStore) : null

        if (validStore?.success && isLegacySyncStampMatching(parsedStamp, rawText, rawImage, rawVideo)) {
          return false
        }

        const now = Date.now()
        if (!validStore?.success) {
          const textModels = safeParseJson<Record<string, StoredTextModelConfig | Record<string, unknown> | null>>(rawText) ?? {}
          const imageModels = safeParseJson<Record<string, ImageModelConfig | null>>(rawImage) ?? {}
          const videoModels = safeParseJson<VideoModelConfig[] | null>(rawVideo)
          const videoList = Array.isArray(videoModels) ? videoModels : null

          const { store } = migrateLegacyRecordsToStore({
            textModels,
            imageModels,
            videoModels: videoList,
            textRegistry: this.textRegistry,
            imageRegistry: this.imageRegistry,
            now,
          })

          const check = verifyMigrationInvariants(
            { textModels, imageModels, videoModels: videoList },
            store,
            this.textRegistry,
            this.imageRegistry,
          )
          if (!check.ok) {
            throw new Error(`Provider connection migration invariant check failed: ${check.errors.join('; ')}`)
          }

          if (!tx.getItem(PROVIDER_CONNECTIONS_LEGACY_SNAPSHOT_KEY)) {
            tx.setItem(
              PROVIDER_CONNECTIONS_LEGACY_SNAPSHOT_KEY,
              JSON.stringify({
                capturedAt: now,
                textModels: rawText,
                imageModels: rawImage,
                videoModels: rawVideo,
              }),
            )
          }

          const stamp = computeLegacySyncStamp(rawText, rawImage, rawVideo, now)
          tx.setItem(PROVIDER_CONNECTIONS_STORAGE_KEY, JSON.stringify(store))
          tx.setItem(PROVIDER_CONNECTIONS_SYNC_STAMP_KEY, JSON.stringify(stamp))
          return true
        }

        // Reconcile external legacy mutations into existing store
        const reconciled = reconcileLegacyChangesIntoStore({
          existingStore: validStore.data,
          previousStamp: parsedStamp,
          rawText,
          rawImage,
          rawVideo,
          textRegistry: this.textRegistry,
          imageRegistry: this.imageRegistry,
          now,
        })
        const nextStamp = computeLegacySyncStamp(rawText, rawImage, rawVideo, now)
        tx.setItem(PROVIDER_CONNECTIONS_STORAGE_KEY, JSON.stringify(reconciled.store))
        tx.setItem(PROVIDER_CONNECTIONS_SYNC_STAMP_KEY, JSON.stringify(nextStamp))
        return reconciled.changed
      })
    }

    // Browser / Dexie / Memory path using CAS commitMultiKeyWrites
    const [rawStore, rawStamp, rawText, rawImage, rawVideo, rawSnapshot] = await Promise.all([
      this.storage.getItem(PROVIDER_CONNECTIONS_STORAGE_KEY),
      this.storage.getItem(PROVIDER_CONNECTIONS_SYNC_STAMP_KEY),
      this.storage.getItem(CORE_SERVICE_KEYS.MODELS),
      this.storage.getItem(CORE_SERVICE_KEYS.IMAGE_MODELS),
      this.storage.getItem(VIDEO_PREF_STORAGE_KEY),
      this.storage.getItem(PROVIDER_CONNECTIONS_LEGACY_SNAPSHOT_KEY),
    ])

    const parsedStamp = safeParseJson<LegacySyncStampV1>(rawStamp)
    const parsedStore = safeParseJson<unknown>(rawStore)
    const validStore = parsedStore ? providerConnectionsStoreV1Schema.safeParse(parsedStore) : null

    if (validStore?.success && isLegacySyncStampMatching(parsedStamp, rawText, rawImage, rawVideo)) {
      return false
    }

    const now = Date.now()
    const writes: MultiKeyWrite[] = []

    if (!validStore?.success) {
      const textModels = safeParseJson<Record<string, StoredTextModelConfig | Record<string, unknown> | null>>(rawText) ?? {}
      const imageModels = safeParseJson<Record<string, ImageModelConfig | null>>(rawImage) ?? {}
      const videoModels = safeParseJson<VideoModelConfig[] | null>(rawVideo)
      const videoList = Array.isArray(videoModels) ? videoModels : null

      const { store } = migrateLegacyRecordsToStore({
        textModels,
        imageModels,
        videoModels: videoList,
        textRegistry: this.textRegistry,
        imageRegistry: this.imageRegistry,
        now,
      })

      const check = verifyMigrationInvariants(
        { textModels, imageModels, videoModels: videoList },
        store,
        this.textRegistry,
        this.imageRegistry,
      )
      if (!check.ok) {
        throw new Error(`Provider connection migration invariant check failed: ${check.errors.join('; ')}`)
      }

      if (!rawSnapshot) {
        writes.push({
          key: PROVIDER_CONNECTIONS_LEGACY_SNAPSHOT_KEY,
          before: null,
          after: {
            capturedAt: now,
            textModels: rawText,
            imageModels: rawImage,
            videoModels: rawVideo,
          },
          emptyValue: null,
        })
      }

      const stamp = computeLegacySyncStamp(rawText, rawImage, rawVideo, now)
      writes.push(
        {
          key: PROVIDER_CONNECTIONS_STORAGE_KEY,
          before: parsedStore,
          after: store,
          emptyValue: null,
        },
        {
          key: PROVIDER_CONNECTIONS_SYNC_STAMP_KEY,
          before: parsedStamp,
          after: stamp,
          emptyValue: null,
        },
      )

      await commitMultiKeyWrites(this.storage, writes)
      return true
    }

    const reconciled = reconcileLegacyChangesIntoStore({
      existingStore: validStore.data,
      previousStamp: parsedStamp,
      rawText,
      rawImage,
      rawVideo,
      textRegistry: this.textRegistry,
      imageRegistry: this.imageRegistry,
      now,
    })
    const nextStamp = computeLegacySyncStamp(rawText, rawImage, rawVideo, now)

    await commitMultiKeyWrites(this.storage, [
      {
        key: PROVIDER_CONNECTIONS_STORAGE_KEY,
        before: parsedStore,
        after: reconciled.store,
        emptyValue: null,
      },
      {
        key: PROVIDER_CONNECTIONS_SYNC_STAMP_KEY,
        before: parsedStamp,
        after: nextStamp,
        emptyValue: null,
      },
    ])
    return reconciled.changed
  }

  private async readStore(): Promise<ProviderConnectionsStoreV1> {
    await this.ensureInitialized()
    await this.reconcileOrMigrate()
    const raw = await this.storage.getItem(PROVIDER_CONNECTIONS_STORAGE_KEY)
    const parsed = safeParseJson<unknown>(raw)
    const result = providerConnectionsStoreV1Schema.safeParse(parsed)
    return result.success ? result.data : emptyStore()
  }

  private async commitStore(
    mutate: (current: ProviderConnectionsStoreV1) => ProviderConnectionsStoreV1,
  ): Promise<ProviderConnectionsStoreV1> {
    await this.ensureInitialized()
    await this.reconcileOrMigrate()

    if (typeof this.rawStorage.withWriteTransaction === 'function') {
      return this.rawStorage.withWriteTransaction((tx) => {
        const rawCurrent = tx.getItem(PROVIDER_CONNECTIONS_STORAGE_KEY)
        const parsed = safeParseJson<unknown>(rawCurrent)
        const valid = providerConnectionsStoreV1Schema.safeParse(parsed)
        const current = valid.success ? valid.data : emptyStore()
        const next = rebuildLegacyIndex(mutate(structuredClone(current)))
        const serializedStore = JSON.stringify(next)
        tx.setItem(PROVIDER_CONNECTIONS_STORAGE_KEY, serializedStore)

        let rawText = tx.getItem(CORE_SERVICE_KEYS.MODELS)
        let rawImage = tx.getItem(CORE_SERVICE_KEYS.IMAGE_MODELS)
        let rawVideo = tx.getItem(VIDEO_PREF_STORAGE_KEY)

        if (this.syncLegacyProjections) {
          const projections = compileStoreProjections(next, this.textRegistry, this.imageRegistry)
          rawText = JSON.stringify(projections.textModels)
          rawImage = JSON.stringify(projections.imageModels)
          tx.setItem(CORE_SERVICE_KEYS.MODELS, rawText)
          tx.setItem(CORE_SERVICE_KEYS.IMAGE_MODELS, rawImage)
          if (projections.videoModels === null) {
            if (rawVideo !== null) tx.removeItem(VIDEO_PREF_STORAGE_KEY)
            rawVideo = null
          } else {
            rawVideo = JSON.stringify(projections.videoModels)
            tx.setItem(VIDEO_PREF_STORAGE_KEY, rawVideo)
          }
        }

        const stamp = computeLegacySyncStamp(rawText, rawImage, rawVideo)
        tx.setItem(PROVIDER_CONNECTIONS_SYNC_STAMP_KEY, JSON.stringify(stamp))
        return next
      })
    }

    // Non-SQLite atomic multi-key CAS commit
    const [rawCurrent, rawStamp, rawTextBefore, rawImageBefore, rawVideoBefore] = await Promise.all([
      this.storage.getItem(PROVIDER_CONNECTIONS_STORAGE_KEY),
      this.storage.getItem(PROVIDER_CONNECTIONS_SYNC_STAMP_KEY),
      this.storage.getItem(CORE_SERVICE_KEYS.MODELS),
      this.storage.getItem(CORE_SERVICE_KEYS.IMAGE_MODELS),
      this.storage.getItem(VIDEO_PREF_STORAGE_KEY),
    ])

    const parsedCurrent = safeParseJson<unknown>(rawCurrent)
    const valid = providerConnectionsStoreV1Schema.safeParse(parsedCurrent)
    const current = valid.success ? valid.data : emptyStore()
    const next = rebuildLegacyIndex(mutate(structuredClone(current)))

    const writes: MultiKeyWrite[] = [
      {
        key: PROVIDER_CONNECTIONS_STORAGE_KEY,
        before: parsedCurrent,
        after: next,
        emptyValue: null,
      },
    ]

    let nextRawText = rawTextBefore
    let nextRawImage = rawImageBefore
    let nextRawVideo = rawVideoBefore

    if (this.syncLegacyProjections) {
      const projections = compileStoreProjections(next, this.textRegistry, this.imageRegistry)
      nextRawText = JSON.stringify(projections.textModels)
      nextRawImage = JSON.stringify(projections.imageModels)
      writes.push(
        {
          key: CORE_SERVICE_KEYS.MODELS,
          before: safeParseJson(rawTextBefore),
          after: projections.textModels,
          emptyValue: null,
        },
        {
          key: CORE_SERVICE_KEYS.IMAGE_MODELS,
          before: safeParseJson(rawImageBefore),
          after: projections.imageModels,
          emptyValue: null,
        },
      )
      if (projections.videoModels === null) {
        if (rawVideoBefore !== null) {
          // Preserve null or empty array cleanly via removeItem after CAS commit
          nextRawVideo = null
        }
      } else {
        nextRawVideo = JSON.stringify(projections.videoModels)
        writes.push({
          key: VIDEO_PREF_STORAGE_KEY,
          before: safeParseJson(rawVideoBefore),
          after: projections.videoModels,
          emptyValue: null,
        })
      }
    }

    const nextStamp = computeLegacySyncStamp(nextRawText, nextRawImage, nextRawVideo)
    writes.push({
      key: PROVIDER_CONNECTIONS_SYNC_STAMP_KEY,
      before: safeParseJson(rawStamp),
      after: nextStamp,
      emptyValue: null,
    })

    await commitMultiKeyWrites(this.storage, writes)
    if (this.syncLegacyProjections && nextRawVideo === null && rawVideoBefore !== null) {
      await this.storage.removeItem(VIDEO_PREF_STORAGE_KEY)
    }

    return next
  }

  private async getActiveVideoConfigIds(): Promise<Set<string>> {
    const raw = await this.storage.getItem(VIDEO_SESSION_STORAGE_KEY)
    if (!raw) return new Set()
    try {
      const first = JSON.parse(raw)
      const session = typeof first === 'string' ? JSON.parse(first) : first
      const runs: VideoRun[] = Array.isArray(session?.runs) ? session.runs : []
      const active = new Set<string>()
      for (const run of runs) {
        if (['submitting', 'unknown', 'queued', 'running'].includes(run.status)) {
          active.add(run.configId ?? 'seedance')
        }
      }
      return active
    } catch {
      return new Set()
    }
  }

  private async assertNoActiveVideoConflict(
    previous: ProviderConnection | null | undefined,
    next: ProviderConnection | null,
  ): Promise<void> {
    if (!previous?.capabilities.video?.models.length) return
    const activeIds = await this.getActiveVideoConfigIds()
    if (activeIds.size === 0) return

    for (const prevEntry of previous.capabilities.video.models) {
      if (!activeIds.has(prevEntry.legacyConfigId)) continue
      const nextEntry = next?.capabilities.video?.models.find(
        (m) => m.legacyConfigId === prevEntry.legacyConfigId,
      )
      if (!next || !next.capabilities.video || !nextEntry) {
        throw new Error('video.error.configInUse')
      }
      const prevCompiled = compileVideoModelConfig(previous, previous.capabilities.video, prevEntry)
      const nextCompiled = compileVideoModelConfig(next, next.capabilities.video, nextEntry)
      if (!sameVideoTaskEndpoint(prevCompiled, nextCompiled)) {
        throw new Error('video.error.configInUse')
      }
    }
  }

  public async listConnections(): Promise<ProviderConnection[]> {
    const store = await this.readStore()
    return Object.values(store.connections)
      .filter((conn): conn is ProviderConnection => conn !== null)
      .map((conn) => {
        if (
          conn.familyId === CHATGPT_SUBSCRIPTION_PROVIDER &&
          this.activeSubscriptionId &&
          conn.id !== this.activeSubscriptionId
        ) {
          return { ...conn, enabled: false }
        }
        return conn
      })
  }

  public async getConnection(id: string): Promise<ProviderConnection | undefined> {
    const list = await this.listConnections()
    return list.find((c) => c.id === id)
  }

  public async saveConnection(connection: ProviderConnection): Promise<ProviderConnection> {
    const now = Date.now()
    const normalized: ProviderConnection = providerConnectionSchema.parse({
      ...connection,
      createdAt: connection.createdAt || now,
      updatedAt: now,
    })

    const existing = await this.getConnection(normalized.id)
    await this.assertNoActiveVideoConflict(existing, normalized)

    await this.commitStore((store) => {
      // Remove tombstones for any legacy IDs being re-created
      for (const modality of ['text', 'image', 'video'] as const) {
        const entryIds = new Set(
          (normalized.capabilities[modality]?.models ?? []).map((m) => m.legacyConfigId),
        )
        store.legacyTombstones[modality] = store.legacyTombstones[modality].filter(
          (id) => !entryIds.has(id),
        )
      }
      store.connections[normalized.id] = normalized
      return store
    })

    return normalized
  }

  public async deleteConnection(id: string): Promise<void> {
    const existing = await this.getConnection(id)
    if (!existing) return
    await this.assertNoActiveVideoConflict(existing, null)

    await this.commitStore((store) => {
      const current = store.connections[id]
      if (current) {
        for (const modality of ['text', 'image', 'video'] as const) {
          const cap = current.capabilities[modality]
          if (!cap) continue
          const tombstoneSet = new Set(store.legacyTombstones[modality])
          for (const entry of cap.models) {
            if (modality !== 'video') {
              tombstoneSet.add(entry.legacyConfigId)
            }
          }
          store.legacyTombstones[modality] = [...tombstoneSet]
        }
      }
      delete store.connections[id]
      return store
    })
  }

  public async setConnectionEnabled(id: string, enabled: boolean): Promise<void> {
    const existing = await this.getConnection(id)
    if (!existing) throw new Error(`Provider connection '${id}' not found`)
    await this.saveConnection({
      ...existing,
      enabled,
      activationState: {
        ...existing.activationState,
        userConfigured: true,
      },
    })
  }

  public async cloneConnection(id: string, nextName?: string): Promise<ProviderConnection> {
    const existing = await this.getConnection(id)
    if (!existing) throw new Error(`Provider connection '${id}' not found`)
    if (existing.familyId === CHATGPT_SUBSCRIPTION_PROVIDER || existing.familyId === 'chrome-built-in') {
      throw new Error(`Provider connection '${existing.familyId}' cannot be cloned`)
    }
    const now = Date.now()
    const suffix = `${now}_${Math.random().toString(36).slice(2, 7)}`
    const cloneId = `conn_${existing.familyId.replace(/[^a-z0-9]/gi, '_')}_${suffix}`
    const clonedCaps: ProviderConnection['capabilities'] = {}

    for (const modality of ['text', 'image', 'video'] as const) {
      const cap = existing.capabilities[modality]
      if (!cap) continue
      const models: EnabledModelEntry[] = cap.models.map((entry, idx) => ({
        ...structuredClone(entry),
        legacyConfigId:
          modality === 'text'
            ? `text_${cap.adapterId.replace(/[^a-z0-9]/gi, '_')}_${suffix}_${idx}`
            : modality === 'image'
              ? `config_${suffix}_${idx}`
              : `video_${suffix}_${idx}`,
      }))
      const nextCap = { ...structuredClone(cap), models }
      if (modality === 'text') clonedCaps.text = nextCap as ModalityCapability<'text'>
      if (modality === 'image') clonedCaps.image = nextCap as ModalityCapability<'image'>
      if (modality === 'video') clonedCaps.video = nextCap as ModalityCapability<'video'>
    }

    const cloned: ProviderConnection = {
      ...structuredClone(existing),
      id: cloneId,
      name: nextName?.trim() || `${existing.name} (Copy)`,
      enabled: false,
      capabilities: clonedCaps,
      createdAt: now,
      updatedAt: now,
    }

    return this.saveConnection(cloned)
  }

  public async resolveLegacyRef(modality: ModelModality, legacyConfigId: string): Promise<{
    connection: ProviderConnection
    capability: ModalityCapability
    entry: EnabledModelEntry
  } | undefined> {
    const store = await this.readStore()
    const mapping = store.legacyIndex[legacyConfigId]
    if (!mapping || mapping.modality !== modality) return undefined
    const connection = store.connections[mapping.connectionId]
    if (!connection) return undefined
    const capability = connection.capabilities[modality]
    if (!capability) return undefined
    const entry = capability.models.find((m) => m.legacyConfigId === legacyConfigId)
    if (!entry) return undefined
    return { connection, capability, entry }
  }

  public async syncSubscriptionConnection(
    ref: string | null,
    catalog: SubscriptionModel[],
  ): Promise<void> {
    this.activeSubscriptionId = ref ? subscriptionConnectionId(ref) : undefined
    const now = Date.now()
    const availableModels = catalog.map(subscriptionModelMetadata)

    await this.commitStore((store) => {
      let preservedName = 'ChatGPT'
      let preservedModelId: string | undefined
      let preservedParams: Record<string, unknown> | undefined
      let preservedEnabled = true

      for (const [id, conn] of Object.entries(store.connections)) {
        if (conn?.familyId === CHATGPT_SUBSCRIPTION_PROVIDER) {
          if (ref && id === subscriptionConnectionId(ref)) {
            preservedName = conn.name
            preservedEnabled = conn.enabled
            const firstEntry = conn.capabilities.text?.models[0]
            if (firstEntry) {
              preservedModelId = firstEntry.modelId
              preservedParams = firstEntry.paramOverrides
            }
          }
          delete store.connections[id]
        }
      }

      if (ref && availableModels.length > 0) {
        const connId = subscriptionConnectionId(ref)
        const chosenModel =
          availableModels.find((m) => m.id === preservedModelId) ?? availableModels[0]
        store.connections[connId] = {
          id: connId,
          familyId: CHATGPT_SUBSCRIPTION_PROVIDER,
          name: preservedName,
          enabled: preservedEnabled,
          region: 'default',
          authKind: 'oauth-subscription',
          auth: { subscriptionRef: ref },
          activationState: { source: 'oauth', userConfigured: true },
          capabilities: {
            text: {
              modality: 'text',
              enabled: true,
              adapterId: CHATGPT_SUBSCRIPTION_PROVIDER,
              defaultModelId: chosenModel.id,
              models: [
                {
                  legacyConfigId: connId,
                  modelId: chosenModel.id,
                  displayName: preservedName,
                  enabled: true,
                  ...(preservedParams ? { paramOverrides: preservedParams } : {}),
                  modelMetaSnapshot: chosenModel as unknown as Record<string, unknown>,
                },
              ],
            },
          },
          createdAt: now,
          updatedAt: now,
        }
      }
      return store
    })
  }

  /** Direct internal helper for legacy facades */
  public async mutateStore(
    mutator: (store: ProviderConnectionsStoreV1) => ProviderConnectionsStoreV1,
  ): Promise<ProviderConnectionsStoreV1> {
    return this.commitStore(mutator)
  }

  public async exportStoreSnapshot(): Promise<ProviderConnectionsStoreV1> {
    const store = await this.readStore()
    // Exclude OAuth subscription connections from backups (never export session refs)
    const filteredConnections: Record<string, ProviderConnection | null> = {}
    for (const [id, conn] of Object.entries(store.connections)) {
      if (conn?.familyId === CHATGPT_SUBSCRIPTION_PROVIDER) continue
      filteredConnections[id] = conn
    }
    return rebuildLegacyIndex({
      ...structuredClone(store),
      connections: filteredConnections,
    })
  }

  public async importStoreSnapshot(snapshot: unknown): Promise<void> {
    const parsed = providerConnectionsStoreV1Schema.safeParse(snapshot)
    if (!parsed.success) {
      throw new Error('Invalid provider connections snapshot format')
    }
    const incoming = parsed.data
    const activeVideoIds = await this.getActiveVideoConfigIds()
    if (activeVideoIds.size > 0) {
      const current = await this.readStore()
      for (const activeId of activeVideoIds) {
        const curMap = current.legacyIndex[activeId]
        const prevConn = curMap ? current.connections[curMap.connectionId] : null
        const nextMap = incoming.legacyIndex[activeId]
        const nextConn = nextMap ? incoming.connections[nextMap.connectionId] : null
        await this.assertNoActiveVideoConflict(prevConn, nextConn ?? null)
      }
    }

    await this.commitStore((current) => {
      // Preserve live ChatGPT OAuth connections on the target machine
      const liveOauth: Record<string, ProviderConnection> = {}
      for (const [id, conn] of Object.entries(current.connections)) {
        if (conn?.familyId === CHATGPT_SUBSCRIPTION_PROVIDER) {
          liveOauth[id] = conn
        }
      }
      const nextConnections: Record<string, ProviderConnection | null> = { ...liveOauth }
      for (const [id, conn] of Object.entries(incoming.connections)) {
        if (conn?.familyId === CHATGPT_SUBSCRIPTION_PROVIDER) continue
        nextConnections[id] = conn
      }
      return {
        ...structuredClone(incoming),
        connections: nextConnections,
      }
    })
  }

  // === IImportExportable ===
  public async exportData(): Promise<ProviderConnectionsStoreV1> {
    return this.exportStoreSnapshot()
  }

  public async importData(data: unknown): Promise<void> {
    await this.importStoreSnapshot(data)
  }

  public async getDataType(): Promise<string> {
    return 'providerConnections'
  }

  public async validateData(data: unknown): Promise<boolean> {
    return providerConnectionsStoreV1Schema.safeParse(data).success
  }
}

export function createProviderConnectionManager(
  storageProvider: IStorageProvider,
  options?: ProviderConnectionManagerOptions,
): ProviderConnectionManager {
  return new ProviderConnectionManager(storageProvider, options)
}
