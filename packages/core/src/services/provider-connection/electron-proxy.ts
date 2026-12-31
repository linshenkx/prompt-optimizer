import { safeSerializeForIPC } from '../../utils/ipc-serialization'
import type { SubscriptionModel } from '../llm/adapters/chatgpt-subscription-adapter'
import type {
  ConnectionProbeResult,
  EnabledModelEntry,
  IProviderConnectionManager,
  ModalityCapability,
  ModalityProbeStatus,
  ModelModality,
  ProviderConnection,
  ProviderConnectionsStoreV1,
} from './types'

/**
 * Electron renderer proxy for ProviderConnectionManager and ConnectionProbeService.
 */
export class ElectronProviderConnectionManagerProxy implements IProviderConnectionManager {
  private readonly api: any

  constructor() {
    if (typeof window === 'undefined' || !(window as any).electronAPI?.providerConnections) {
      throw new Error('ElectronProviderConnectionManagerProxy requires window.electronAPI.providerConnections')
    }
    this.api = (window as any).electronAPI.providerConnections
  }

  async ensureInitialized(): Promise<void> {
    await this.api.ensureInitialized()
  }

  async isInitialized(): Promise<boolean> {
    return this.api.isInitialized()
  }

  async listConnections(): Promise<ProviderConnection[]> {
    return this.api.list()
  }

  async getConnection(id: string): Promise<ProviderConnection | undefined> {
    const result = await this.api.get(id)
    return result ?? undefined
  }

  async saveConnection(connection: ProviderConnection): Promise<ProviderConnection> {
    return this.api.save(safeSerializeForIPC(connection))
  }

  async deleteConnection(id: string): Promise<void> {
    await this.api.delete(id)
  }

  async setConnectionEnabled(id: string, enabled: boolean): Promise<void> {
    await this.api.setEnabled(id, enabled)
  }

  async cloneConnection(id: string, nextName?: string): Promise<ProviderConnection> {
    return this.api.clone(id, nextName)
  }

  async resolveLegacyRef(modality: ModelModality, legacyConfigId: string): Promise<{
    connection: ProviderConnection
    capability: ModalityCapability
    entry: EnabledModelEntry
  } | undefined> {
    const list = await this.listConnections()
    for (const connection of list) {
      const capability = connection.capabilities[modality]
      const entry = capability?.models.find((m) => m.legacyConfigId === legacyConfigId)
      if (capability && entry) return { connection, capability, entry }
    }
    return undefined
  }

  async syncSubscriptionConnection(_ref: string | null, _catalog: SubscriptionModel[]): Promise<void> {
    // Managed by main process directly
  }

  async reconcileFromLegacyStorage(): Promise<boolean> {
    return this.api.reconcile()
  }

  async exportStoreSnapshot(): Promise<ProviderConnectionsStoreV1> {
    return this.api.exportSnapshot()
  }

  async importStoreSnapshot(snapshot: unknown): Promise<void> {
    await this.api.importSnapshot(safeSerializeForIPC(snapshot))
  }

  async testConnectionDraft(draft: ProviderConnection): Promise<ConnectionProbeResult> {
    return this.api.testDraft(safeSerializeForIPC(draft))
  }

  async testModalityDraft(
    draft: ProviderConnection,
    modality: ModelModality,
    modelId?: string,
  ): Promise<ModalityProbeStatus> {
    return this.api.testModalityDraft(safeSerializeForIPC(draft), modality, modelId)
  }

  async exportData(): Promise<ProviderConnectionsStoreV1> {
    return this.exportStoreSnapshot()
  }

  async importData(data: unknown): Promise<void> {
    await this.importStoreSnapshot(data)
  }

  async getDataType(): Promise<string> {
    return 'providerConnections'
  }

  async validateData(data: unknown): Promise<boolean> {
    return this.api.validateData(safeSerializeForIPC(data))
  }
}
