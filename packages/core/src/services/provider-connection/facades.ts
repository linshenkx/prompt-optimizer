import type { IModelManager, TextModelConfig } from '../model/types'
import type { ITextAdapterRegistry } from '../llm/types'
import { decodeTextModelSelection, decodeImageModelSelection, resolveTextModelSelection } from '../model/selection'
import { resolveRuntimeImageModel } from '../model/runtime-selection'
import type {
  IImageAdapterRegistry,
  IImageModelManager,
  ImageModelConfig,
  ImageModelConfigInput,
} from '../image/types'
import {
  DEFAULT_VIDEO_CONFIG_ID,
  defaultVideoConfig,
  normalizeVideoBaseURL,
  resolveVideoApiKey,
  summarizeVideoModel,
  type VideoModelConfig,
  type VideoModelSummary,
} from '../video-model/manager'
import { resolveVideoModelSpec } from '../video-model/catalog'
import {
  compileImageModelConfig,
  compileTextModelConfig,
  compileVideoModelConfig,
} from './compiler'
import {
  getProviderFamilySpec,
  isOfficialBaseURLForFamily,
  mapLegacyProviderToFamily,
  normalizeUrlString,
} from './family-catalog'
import type { ProviderConnectionManager } from './manager'
import type {
  EnabledModelEntry,
  ModalityCapability,
  ProviderConnection,
} from './types'

function countTotalEntries(conn: ProviderConnection): number {
  return (
    (conn.capabilities.text?.models.length ?? 0) +
    (conn.capabilities.image?.models.length ?? 0) +
    (conn.capabilities.video?.models.length ?? 0)
  )
}

function isSharedConnection(conn: ProviderConnection): boolean {
  return countTotalEntries(conn) > 1
}

/**
 * Facade implementing IModelManager backed by ProviderConnectionManager.
 * Preserves 100% compatibility with legacy workspaces, selectors, and MCP tools.
 */
export class ProviderBackedTextModelManager implements IModelManager {
  constructor(
    private readonly connections: ProviderConnectionManager,
    private readonly textRegistry?: ITextAdapterRegistry,
  ) {}

  async ensureInitialized(): Promise<void> {
    await this.connections.ensureInitialized()
  }

  async isInitialized(): Promise<boolean> {
    return this.connections.isInitialized()
  }

  async getAllModels(): Promise<TextModelConfig[]> {
    const list = await this.connections.listConnections()
    const result: TextModelConfig[] = []
    for (const conn of list) {
      const cap = conn.capabilities.text
      if (!cap) continue
      for (const entry of cap.models) {
        result.push(compileTextModelConfig(conn, cap, entry, this.textRegistry))
      }
    }
    return result
  }

  async getEnabledModels(): Promise<TextModelConfig[]> {
    const all = await this.getAllModels()
    return all.filter((m) => m.enabled)
  }

  async getModel(key: string): Promise<TextModelConfig | undefined> {
    const direct = await this.connections.resolveLegacyRef('text', key)
    if (direct) {
      return compileTextModelConfig(
        direct.connection,
        direct.capability as ModalityCapability<'text'>,
        direct.entry,
        this.textRegistry,
      )
    }

    const selection = decodeTextModelSelection(key)
    if (!selection) return undefined
    const base = await this.getModel(selection.configId)
    if (!base) return undefined
    const registry = this.textRegistry ?? (new (await import('../llm/adapters/registry')).TextAdapterRegistry())
    return resolveTextModelSelection(base, selection, registry)
  }

  async addModel(key: string, config: TextModelConfig): Promise<void> {
    const connCfg = config.connectionConfig ?? {}
    const providerId = config.providerId || config.providerMeta?.id || 'openai-compatible'
    const baseURL = typeof connCfg.baseURL === 'string' ? connCfg.baseURL.trim() : ''
    const mapped = mapLegacyProviderToFamily('text', providerId, baseURL, connCfg.localServiceKind)
    const spec = getProviderFamilySpec(mapped.familyId)
    const now = Date.now()

    const entry: EnabledModelEntry = {
      legacyConfigId: key,
      modelId: config.modelId || config.modelMeta?.id || 'custom-model',
      displayName: config.name,
      enabled: config.enabled,
      ...(config.paramOverrides ? { paramOverrides: { ...config.paramOverrides } } : {}),
      ...(config.modelMeta ? { modelMetaSnapshot: config.modelMeta as unknown as Record<string, unknown> } : {}),
      ...(config.activationState ? { activationState: { ...config.activationState } } : {}),
    }

    await this.connections.mutateStore((store) => {
      const connId = `conn_${mapped.familyId.replace(/[^a-z0-9]/gi, '_')}_${key.replace(/[^a-z0-9_-]/gi, '_')}`
      const isOfficial = isOfficialBaseURLForFamily(mapped.familyId, mapped.region, 'text', baseURL)
      store.connections[connId] = {
        id: connId,
        familyId: mapped.familyId,
        name: config.name || spec.name,
        enabled: config.enabled,
        region: mapped.region,
        ...(isOfficial ? {} : { baseURL }),
        authKind: spec.authKind,
        auth: {
          ...(connCfg.apiKey !== undefined ? { apiKey: String(connCfg.apiKey) } : {}),
          ...(connCfg.accountId !== undefined ? { accountId: String(connCfg.accountId) } : {}),
          ...(connCfg.customHeaders ? { customHeaders: { ...connCfg.customHeaders } } : {}),
          ...(connCfg.subscriptionRef ? { subscriptionRef: String(connCfg.subscriptionRef) } : {}),
        },
        activationState: {
          source: 'user',
          ...(config.activationState?.userConfigured !== undefined ? { userConfigured: config.activationState.userConfigured } : {}),
        },
        capabilities: {
          text: {
            modality: 'text',
            enabled: true,
            adapterId: mapped.adapterId,
            models: [entry],
            defaultModelId: entry.modelId,
            ...(connCfg.requestStyle || connCfg.localServiceKind
              ? {
                meta: {
                  ...(connCfg.requestStyle ? { requestStyle: connCfg.requestStyle } : {}),
                  ...(connCfg.localServiceKind ? { localServiceKind: connCfg.localServiceKind } : {}),
                },
              }
              : {}),
          },
        },
        createdAt: now,
        updatedAt: now,
      }
      store.legacyTombstones.text = store.legacyTombstones.text.filter((id) => id !== key)
      return store
    })
  }

  async updateModel(key: string, partial: Partial<TextModelConfig>): Promise<void> {
    await this.connections.mutateStore((store) => {
      const ref = store.legacyIndex[key]
      if (!ref || ref.modality !== 'text') {
        throw new Error(`Model ${key} not found`)
      }
      const conn = store.connections[ref.connectionId]
      const cap = conn?.capabilities.text
      const entry = cap?.models.find((m) => m.legacyConfigId === key)
      if (!conn || !cap || !entry) {
        throw new Error(`Model ${key} not found`)
      }

      const shared = isSharedConnection(conn)
      if (partial.name !== undefined) {
        entry.displayName = partial.name
        if (!shared) conn.name = partial.name
      }
      if (partial.enabled !== undefined) {
        entry.enabled = partial.enabled
        if (partial.enabled) {
          conn.enabled = true
          cap.enabled = true
        } else if (!shared) {
          conn.enabled = false
        }
      }
      if (partial.modelId !== undefined || partial.modelMeta?.id !== undefined) {
        entry.modelId = partial.modelId || partial.modelMeta!.id
        if (cap.models.length === 1) cap.defaultModelId = entry.modelId
      }
      if (partial.modelMeta !== undefined) {
        entry.modelMetaSnapshot = partial.modelMeta as unknown as Record<string, unknown>
      }
      if (partial.paramOverrides !== undefined) {
        entry.paramOverrides = { ...partial.paramOverrides }
      }
      if (partial.activationState !== undefined) {
        entry.activationState = { ...partial.activationState }
      }
      if (partial.connectionConfig !== undefined) {
        const nextCfg = partial.connectionConfig
        if (shared) {
          // Shared connection: write credential/endpoint overrides at modality level to protect image/video
          cap.override = {
            ...(cap.override ?? {}),
            ...(nextCfg.apiKey !== undefined ? { apiKey: String(nextCfg.apiKey) } : {}),
            ...(nextCfg.baseURL !== undefined ? { baseURL: String(nextCfg.baseURL) } : {}),
            ...(nextCfg.accountId !== undefined ? { accountId: String(nextCfg.accountId) } : {}),
            ...(nextCfg.requestStyle !== undefined ? { requestStyle: nextCfg.requestStyle } : {}),
            ...(nextCfg.customHeaders !== undefined ? { customHeaders: { ...nextCfg.customHeaders } } : {}),
          }
        } else {
          if (nextCfg.apiKey !== undefined) conn.auth.apiKey = String(nextCfg.apiKey)
          if (nextCfg.accountId !== undefined) conn.auth.accountId = String(nextCfg.accountId)
          if (nextCfg.customHeaders !== undefined) conn.auth.customHeaders = { ...nextCfg.customHeaders }
          if (nextCfg.baseURL !== undefined) {
            const rawUrl = String(nextCfg.baseURL).trim()
            conn.baseURL = isOfficialBaseURLForFamily(conn.familyId, conn.region, 'text', rawUrl)
              ? undefined
              : rawUrl
          }
          if (nextCfg.requestStyle !== undefined) {
            cap.meta = { ...(cap.meta ?? {}), requestStyle: nextCfg.requestStyle }
          }
        }
      }
      conn.updatedAt = Date.now()
      return store
    })
  }

  async deleteModel(key: string): Promise<void> {
    await this.connections.mutateStore((store) => {
      const ref = store.legacyIndex[key]
      if (!ref || ref.modality !== 'text') return store
      const conn = store.connections[ref.connectionId]
      const cap = conn?.capabilities.text
      if (!conn || !cap) return store

      cap.models = cap.models.filter((m) => m.legacyConfigId !== key)
      if (cap.models.length === 0) {
        delete conn.capabilities.text
      }
      if (countTotalEntries(conn) === 0) {
        delete store.connections[conn.id]
      }
      if (!store.legacyTombstones.text.includes(key)) {
        store.legacyTombstones.text.push(key)
      }
      return store
    })
  }

  async enableModel(key: string): Promise<void> {
    await this.updateModel(key, { enabled: true })
  }

  async disableModel(key: string): Promise<void> {
    await this.updateModel(key, { enabled: false })
  }

  async exportData(): Promise<TextModelConfig[]> {
    return this.getAllModels()
  }

  async importData(data: unknown): Promise<void> {
    if (!Array.isArray(data)) throw new Error('Invalid text model import data')
    for (const item of data as TextModelConfig[]) {
      const existing = await this.getModel(item.id)
      if (existing) await this.updateModel(item.id, item)
      else await this.addModel(item.id, item)
    }
  }

  async getDataType(): Promise<string> {
    return 'models'
  }

  async validateData(data: unknown): Promise<boolean> {
    return Array.isArray(data)
  }
}

/**
 * Facade implementing IImageModelManager backed by ProviderConnectionManager.
 */
export class ProviderBackedImageModelManager implements IImageModelManager {
  constructor(
    private readonly connections: ProviderConnectionManager,
    private readonly imageRegistry?: IImageAdapterRegistry,
  ) {}

  async ensureInitialized(): Promise<void> {
    await this.connections.ensureInitialized()
  }

  async isInitialized(): Promise<boolean> {
    return this.connections.isInitialized()
  }

  async getAllConfigs(): Promise<ImageModelConfig[]> {
    const list = await this.connections.listConnections()
    const result: ImageModelConfig[] = []
    for (const conn of list) {
      const cap = conn.capabilities.image
      if (!cap) continue
      for (const entry of cap.models) {
        result.push(compileImageModelConfig(conn, cap, entry, this.imageRegistry))
      }
    }
    return result
  }

  async getEnabledConfigs(): Promise<ImageModelConfig[]> {
    const all = await this.getAllConfigs()
    return all.filter((c) => c.enabled)
  }

  async getConfig(id: string): Promise<ImageModelConfig | null> {
    const direct = await this.connections.resolveLegacyRef('image', id)
    if (direct) {
      return compileImageModelConfig(
        direct.connection,
        direct.capability as ModalityCapability<'image'>,
        direct.entry,
        this.imageRegistry,
      )
    }
    const selection = decodeImageModelSelection(id)
    if (!selection) return null
    const base = await this.getConfig(selection.configId)
    if (!base) return null
    const registry = this.imageRegistry ?? (await import('../image/adapters/registry')).createImageAdapterRegistry()
    return resolveRuntimeImageModel(base, selection, registry)
  }

  async addConfig(config: ImageModelConfigInput): Promise<void> {
    const connCfg = config.connectionConfig ?? {}
    const baseURL = typeof connCfg.baseURL === 'string' ? connCfg.baseURL.trim() : ''
    const mapped = mapLegacyProviderToFamily('image', config.providerId, baseURL)
    const spec = getProviderFamilySpec(mapped.familyId)
    const now = Date.now()

    const entry: EnabledModelEntry = {
      legacyConfigId: config.id,
      modelId: config.modelId,
      displayName: config.name,
      enabled: config.enabled,
      ...(config.paramOverrides ? { paramOverrides: { ...config.paramOverrides } } : {}),
      ...(config.model ? { modelMetaSnapshot: config.model as unknown as Record<string, unknown> } : {}),
      ...(config.activationState ? { activationState: { ...config.activationState } } : {}),
    }

    await this.connections.mutateStore((store) => {
      const connId = `conn_${mapped.familyId.replace(/[^a-z0-9]/gi, '_')}_${config.id.replace(/[^a-z0-9_-]/gi, '_')}`
      const isOfficial = isOfficialBaseURLForFamily(mapped.familyId, mapped.region, 'image', baseURL)
      store.connections[connId] = {
        id: connId,
        familyId: mapped.familyId,
        name: config.name || spec.name,
        enabled: config.enabled,
        region: mapped.region,
        ...(isOfficial ? {} : { baseURL }),
        authKind: spec.authKind,
        auth: {
          ...(connCfg.apiKey !== undefined ? { apiKey: String(connCfg.apiKey) } : {}),
          ...(connCfg.accountId !== undefined ? { accountId: String(connCfg.accountId) } : {}),
        },
        activationState: {
          source: 'user',
          ...(config.activationState?.userConfigured !== undefined ? { userConfigured: config.activationState.userConfigured } : {}),
        },
        capabilities: {
          image: {
            modality: 'image',
            enabled: true,
            adapterId: mapped.adapterId,
            models: [entry],
            defaultModelId: entry.modelId,
          },
        },
        createdAt: now,
        updatedAt: now,
      }
      store.legacyTombstones.image = store.legacyTombstones.image.filter((id) => id !== config.id)
      return store
    })
  }

  async updateConfig(id: string, updates: Partial<ImageModelConfig>): Promise<void> {
    await this.connections.mutateStore((store) => {
      const ref = store.legacyIndex[id]
      if (!ref || ref.modality !== 'image') {
        throw new Error(`Image model config ${id} not found`)
      }
      const conn = store.connections[ref.connectionId]
      const cap = conn?.capabilities.image
      const entry = cap?.models.find((m) => m.legacyConfigId === id)
      if (!conn || !cap || !entry) {
        throw new Error(`Image model config ${id} not found`)
      }

      const shared = isSharedConnection(conn)
      if (updates.name !== undefined) {
        entry.displayName = updates.name
        if (!shared) conn.name = updates.name
      }
      if (updates.enabled !== undefined) {
        entry.enabled = updates.enabled
        if (updates.enabled) {
          conn.enabled = true
          cap.enabled = true
        } else if (!shared) {
          conn.enabled = false
        }
      }
      if (updates.modelId !== undefined) {
        entry.modelId = updates.modelId
        if (cap.models.length === 1) cap.defaultModelId = entry.modelId
      }
      if (updates.model !== undefined) {
        entry.modelMetaSnapshot = updates.model as unknown as Record<string, unknown>
      }
      if (updates.paramOverrides !== undefined) {
        entry.paramOverrides = { ...updates.paramOverrides }
      }
      if (updates.connectionConfig !== undefined) {
        const nextCfg = updates.connectionConfig
        if (shared) {
          cap.override = {
            ...(cap.override ?? {}),
            ...(nextCfg.apiKey !== undefined ? { apiKey: String(nextCfg.apiKey) } : {}),
            ...(nextCfg.baseURL !== undefined ? { baseURL: String(nextCfg.baseURL) } : {}),
            ...(nextCfg.accountId !== undefined ? { accountId: String(nextCfg.accountId) } : {}),
          }
        } else {
          if (nextCfg.apiKey !== undefined) conn.auth.apiKey = String(nextCfg.apiKey)
          if (nextCfg.accountId !== undefined) conn.auth.accountId = String(nextCfg.accountId)
          if (nextCfg.baseURL !== undefined) {
            const rawUrl = String(nextCfg.baseURL).trim()
            conn.baseURL = isOfficialBaseURLForFamily(conn.familyId, conn.region, 'image', rawUrl)
              ? undefined
              : rawUrl
          }
        }
      }
      conn.updatedAt = Date.now()
      return store
    })
  }

  async deleteConfig(id: string): Promise<void> {
    await this.connections.mutateStore((store) => {
      const ref = store.legacyIndex[id]
      if (!ref || ref.modality !== 'image') return store
      const conn = store.connections[ref.connectionId]
      const cap = conn?.capabilities.image
      if (!conn || !cap) return store

      cap.models = cap.models.filter((m) => m.legacyConfigId !== id)
      if (cap.models.length === 0) {
        delete conn.capabilities.image
      }
      if (countTotalEntries(conn) === 0) {
        delete store.connections[conn.id]
      }
      if (!store.legacyTombstones.image.includes(id)) {
        store.legacyTombstones.image.push(id)
      }
      return store
    })
  }

  async exportData(): Promise<ImageModelConfig[]> {
    return this.getAllConfigs()
  }

  async importData(data: unknown): Promise<void> {
    if (!Array.isArray(data)) throw new Error('Invalid image model import data')
    for (const item of data as ImageModelConfig[]) {
      const existing = await this.getConfig(item.id)
      if (existing) await this.updateConfig(item.id, item)
      else await this.addConfig(item)
    }
  }

  async getDataType(): Promise<string> {
    return 'image-model-configs'
  }

  async validateData(data: unknown): Promise<boolean> {
    return Array.isArray(data)
  }
}

/**
 * Facade matching VideoModelManager backed by ProviderConnectionManager.
 */
export class ProviderBackedVideoModelManager {
  constructor(private readonly connections: ProviderConnectionManager) {}

  private async currentConfigs(): Promise<VideoModelConfig[]> {
    const list = await this.connections.listConnections()
    const configs: VideoModelConfig[] = []
    for (const conn of list) {
      const cap = conn.capabilities.video
      if (!cap) continue
      for (const entry of cap.models) {
        configs.push(compileVideoModelConfig(conn, cap, entry))
      }
    }
    if (configs.length === 0) {
      const def = defaultVideoConfig()
      if (resolveVideoApiKey(def)) return [def]
    }
    return configs
  }

  async listModels(): Promise<VideoModelSummary[]> {
    return (await this.currentConfigs()).map(summarizeVideoModel)
  }

  async getConfig(id: string): Promise<VideoModelConfig> {
    const found = (await this.currentConfigs()).find((item) => item.id === id)
    if (!found) throw new Error('video.error.configMissing')
    return found
  }

  async saveConfig(value: VideoModelConfig, previous: VideoModelConfig | null): Promise<void> {
    const normalizedBaseURL = normalizeVideoBaseURL(value.baseURL)
    if (!resolveVideoModelSpec(value.providerId, value.modelId)) {
      throw new Error('video.error.config')
    }
    const existing = (await this.currentConfigs()).find((item) => item.id === value.id) ?? null
    if (JSON.stringify(existing) !== JSON.stringify(previous)) {
      throw new Error('video.error.configChanged')
    }

    const mapped = mapLegacyProviderToFamily('video', value.providerId, normalizedBaseURL)
    const spec = getProviderFamilySpec(mapped.familyId)
    const now = Date.now()

    const direct = await this.connections.resolveLegacyRef('video', value.id)
    if (direct) {
      const conn = structuredClone(direct.connection)
      const cap = conn.capabilities.video!
      const entry = cap.models.find((m) => m.legacyConfigId === value.id)!
      const shared = isSharedConnection(conn)

      entry.displayName = value.name
      entry.modelId = value.modelId
      entry.customModel = value.customModel
      entry.enabled = value.enabled
      if (value.enabled) {
        conn.enabled = true
        cap.enabled = true
      } else if (!shared) {
        conn.enabled = false
      }

      if (shared) {
        const currentEndpointUrl = conn.baseURL || ''
        cap.override = {
          ...(cap.override ?? {}),
          ...(value.apiKey !== (conn.auth.apiKey ?? '') ? { apiKey: value.apiKey } : {}),
          ...(normalizeUrlString(normalizedBaseURL) !== normalizeUrlString(currentEndpointUrl) &&
            !isOfficialBaseURLForFamily(conn.familyId, conn.region, 'video', normalizedBaseURL)
            ? { baseURL: normalizedBaseURL }
            : {}),
        }
      } else {
        conn.name = value.name
        conn.auth.apiKey = value.apiKey
        conn.baseURL = isOfficialBaseURLForFamily(conn.familyId, conn.region, 'video', normalizedBaseURL)
          ? undefined
          : normalizedBaseURL
      }
      await this.connections.saveConnection(conn)
      return
    }

    const connId = `conn_${mapped.familyId.replace(/[^a-z0-9]/gi, '_')}_${value.id.replace(/[^a-z0-9_-]/gi, '_')}`
    const isOfficial = isOfficialBaseURLForFamily(mapped.familyId, mapped.region, 'video', normalizedBaseURL)
    await this.connections.saveConnection({
      id: connId,
      familyId: mapped.familyId,
      name: value.name || spec.name,
      enabled: value.enabled,
      region: mapped.region,
      ...(isOfficial ? {} : { baseURL: normalizedBaseURL }),
      authKind: spec.authKind,
      auth: { apiKey: value.apiKey },
      activationState: { source: 'user', userConfigured: true },
      capabilities: {
        video: {
          modality: 'video',
          enabled: true,
          adapterId: mapped.adapterId,
          defaultModelId: value.modelId,
          models: [
            {
              legacyConfigId: value.id,
              modelId: value.modelId,
              displayName: value.name,
              ...(value.customModel ? { customModel: value.customModel } : {}),
              enabled: value.enabled,
            },
          ],
        },
      },
      createdAt: now,
      updatedAt: now,
    })
  }

  async setEnabled(id: string, enabled: boolean): Promise<void> {
    const existing = await this.getConfig(id)
    await this.saveConfig({ ...existing, enabled }, existing)
  }

  async removeConfig(id: string): Promise<void> {
    const direct = await this.connections.resolveLegacyRef('video', id)
    if (!direct) return
    const conn = structuredClone(direct.connection)
    const cap = conn.capabilities.video
    if (!cap) return
    cap.models = cap.models.filter((m) => m.legacyConfigId !== id)
    if (cap.models.length === 0) {
      delete conn.capabilities.video
    }
    if (countTotalEntries(conn) === 0) {
      await this.connections.deleteConnection(conn.id)
    } else {
      await this.connections.saveConnection(conn)
    }
  }

  async exportData(): Promise<VideoModelConfig[] | null> {
    const list = await this.connections.listConnections()
    const configs: VideoModelConfig[] = []
    for (const conn of list) {
      const cap = conn.capabilities.video
      if (!cap) continue
      for (const entry of cap.models) {
        configs.push(compileVideoModelConfig(conn, cap, entry))
      }
    }
    return configs.length > 0 ? configs : null
  }

  async getDataType(): Promise<string> {
    return 'videoModels'
  }

  async validateData(data: unknown): Promise<boolean> {
    return Array.isArray(data) || (!!data && typeof data === 'object')
  }

  async importData(data: unknown): Promise<void> {
    const list: VideoModelConfig[] = Array.isArray(data) ? data : []
    for (const item of list) {
      const existing = (await this.currentConfigs()).find((c) => c.id === item.id) ?? null
      await this.saveConfig(item, existing)
    }
  }
}

export const DEFAULT_LEGACY_VIDEO_ID = DEFAULT_VIDEO_CONFIG_ID
