import { ref, unref, watch, type MaybeRef } from 'vue'
import type { ModelModality, ProviderConnection } from '@prompt-optimizer/core'
import type { AppServices } from '../../types/services'

export interface ConnectionGroupMeta {
  connectionId: string
  defaultModelId?: string
}

export interface GroupedConnectionBucket<T> {
  groupKey: string
  connectionId?: string
  defaultModelId?: string
  items: T[]
}

/**
 * Groups legacy per-model items strictly by their parent ProviderConnection.id.
 * - Items from the SAME ProviderConnection (multiple mounted models sharing credentials)
 *   are grouped together, with the modality's defaultModelId item ordered first.
 * - Items from DIFFERENT ProviderConnections (even with identical names, e.g. two custom
 *   OpenAI-compatible endpoints with different baseURLs or API keys) NEVER merge.
 * - Items without connection metadata fall back to 1-item-per-group for full compatibility.
 */
export function groupLegacyItemsByConnection<T>(
  items: readonly T[],
  getLegacyId: (item: T) => string,
  getModelId: (item: T) => string,
  resolveMeta: (legacyId: string) => ConnectionGroupMeta | undefined,
): GroupedConnectionBucket<T>[] {
  const buckets: GroupedConnectionBucket<T>[] = []
  const byConnection = new Map<string, GroupedConnectionBucket<T>>()

  for (const item of items) {
    const legacyId = getLegacyId(item)
    const meta = resolveMeta(legacyId)
    if (!meta?.connectionId) {
      buckets.push({
        groupKey: legacyId,
        items: [item],
      })
      continue
    }

    let bucket = byConnection.get(meta.connectionId)
    if (!bucket) {
      bucket = {
        groupKey: meta.connectionId,
        connectionId: meta.connectionId,
        defaultModelId: meta.defaultModelId,
        items: [],
      }
      byConnection.set(meta.connectionId, bucket)
      buckets.push(bucket)
    }
    bucket.items.push(item)
  }

  for (const bucket of buckets) {
    if (bucket.items.length > 1 && bucket.defaultModelId) {
      const idx = bucket.items.findIndex((item) => getModelId(item) === bucket.defaultModelId)
      if (idx > 0) {
        const [defItem] = bucket.items.splice(idx, 1)
        bucket.items.unshift(defItem)
      }
    }
  }

  return buckets
}

export function buildLegacyConnectionLookup(
  connections: readonly ProviderConnection[],
  modality: ModelModality,
): Map<string, ConnectionGroupMeta> {
  const map = new Map<string, ConnectionGroupMeta>()
  for (const conn of connections) {
    const cap = conn.capabilities[modality]
    if (!cap) continue
    for (const entry of cap.models) {
      map.set(entry.legacyConfigId, {
        connectionId: conn.id,
        defaultModelId: cap.defaultModelId,
      })
    }
  }
  return map
}

export function useConnectionGrouping(
  servicesRef: MaybeRef<AppServices | null | undefined>,
  modality: ModelModality,
  refreshTrigger: () => unknown,
) {
  const lookup = ref<Map<string, ConnectionGroupMeta>>(new Map())

  async function refreshLookup() {
    const mgr = unref(servicesRef)?.providerConnectionManager
    if (!mgr) {
      lookup.value = new Map()
      return
    }
    try {
      const connections = await mgr.listConnections()
      lookup.value = buildLegacyConnectionLookup(connections, modality)
    } catch {
      // Keep previous lookup if transient storage read fails
    }
  }

  watch(
    [() => unref(servicesRef)?.providerConnectionManager, refreshTrigger],
    () => {
      void refreshLookup()
    },
    { immediate: true },
  )

  return {
    lookup,
    refreshLookup,
    resolveMeta: (legacyId: string) => lookup.value.get(legacyId),
  }
}
