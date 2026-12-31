import type { IProviderConnectionManager } from '@prompt-optimizer/core'

export const PROVIDER_CONNECTIONS_FILE_NAME = 'provider-connections.json'

export type BackupProviderConnectionManager = Pick<
  IProviderConnectionManager,
  'exportStoreSnapshot' | 'importStoreSnapshot' | 'validateData'
>

export async function exportProviderConnectionsCompanionJson(
  manager?: BackupProviderConnectionManager | null,
): Promise<string | null> {
  if (!manager) return null
  try {
    const snapshot = await manager.exportStoreSnapshot()
    return JSON.stringify(snapshot, null, 2)
  } catch (error) {
    console.warn('[Backup] Failed to export provider-connections companion snapshot:', error)
    return null
  }
}

export async function validateProviderConnectionsCompanionJson(
  rawJson: string | null | undefined,
  manager?: BackupProviderConnectionManager | null,
): Promise<unknown | null> {
  if (!rawJson || !manager) return null
  const parsed = JSON.parse(rawJson) as unknown
  const valid = await manager.validateData(parsed)
  if (!valid) {
    throw new Error('Invalid provider-connections.json backup snapshot')
  }
  return parsed
}

export async function restoreProviderConnectionsCompanionSnapshot(
  parsedSnapshot: unknown | null,
  manager?: BackupProviderConnectionManager | null,
): Promise<boolean> {
  if (!parsedSnapshot || !manager) return false
  await manager.importStoreSnapshot(parsedSnapshot)
  return true
}

export async function uploadRemoteProviderConnectionsCompanion(
  objectStore: { put(path: string, body: string, opts?: { contentType?: string }): Promise<unknown> },
  path: string,
  enabled: boolean,
  manager?: BackupProviderConnectionManager | null,
): Promise<string | undefined> {
  if (!enabled) return undefined
  const json = await exportProviderConnectionsCompanionJson(manager)
  if (!json) return undefined
  await objectStore.put(path, json, { contentType: 'application/json' })
  return path
}

export async function loadAndValidateRemoteProviderConnectionsCompanion(
  objectStore: { getText(path: string): Promise<string> },
  path: string | undefined,
  enabled: boolean,
  manager?: BackupProviderConnectionManager | null,
): Promise<unknown | null> {
  if (!enabled || !path || !manager) return null
  const raw = await objectStore.getText(path)
  return validateProviderConnectionsCompanionJson(raw, manager)
}
