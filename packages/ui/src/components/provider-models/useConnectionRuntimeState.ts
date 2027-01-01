import { computed, ref, type ComputedRef } from 'vue'
import type {
  ConnectionProbeResult,
  EnabledModelEntry,
  ModelModality,
  ProtocolDetectionResult,
} from '@prompt-optimizer/core'
import type { ModelRowProbeResult } from './ModalityModelRow.vue'

export interface ModelOptionItem {
  value: string
  label: string
}

export function buildModelRowKey(
  modality: ModelModality,
  entry: Pick<EnabledModelEntry, 'legacyConfigId' | 'modelId'>,
): string {
  return `${modality}:${entry.legacyConfigId}:${entry.modelId}`
}

export function useConnectionRuntimeState(activeConnectionId: ComputedRef<string>) {
  // All probe / detect / fetch states are strictly scoped by connectionId so
  // switching providers mid-test never bleeds spinners or loses completed results.
  const probingConnectionById = ref<Record<string, boolean>>({})
  const connectionProbeResultById = ref<Record<string, ConnectionProbeResult | null>>({})
  const detectingProtocolById = ref<Record<string, boolean>>({})
  const protocolDetectResultById = ref<Record<string, ProtocolDetectionResult | null>>({})
  const modelProbingByKey = ref<Record<string, boolean>>({})
  const modelProbeResultsByKey = ref<Record<string, ModelRowProbeResult>>({})
  const batchProbingByKey = ref<Record<string, boolean>>({})
  const fetchedModelsByKey = ref<Record<string, ModelOptionItem[]>>({})
  const fetchingByKey = ref<Record<string, boolean>>({})
  const localApiKeyRequiredById = ref<Record<string, boolean>>({})

  const probingConnection = computed(() =>
    Boolean(activeConnectionId.value && probingConnectionById.value[activeConnectionId.value]),
  )
  const connectionProbeResult = computed(() =>
    activeConnectionId.value ? (connectionProbeResultById.value[activeConnectionId.value] ?? null) : null,
  )
  const detectingProtocol = computed(() =>
    Boolean(activeConnectionId.value && detectingProtocolById.value[activeConnectionId.value]),
  )
  const protocolDetectResult = computed(() =>
    activeConnectionId.value ? (protocolDetectResultById.value[activeConnectionId.value] ?? null) : null,
  )
  const localApiKeyRequired = computed(() =>
    Boolean(activeConnectionId.value && localApiKeyRequiredById.value[activeConnectionId.value]),
  )

  const fetchedModels = computed<Partial<Record<ModelModality, ModelOptionItem[]>>>(() => {
    const cid = activeConnectionId.value
    if (!cid) return {}
    return {
      text: fetchedModelsByKey.value[`${cid}:text`],
      image: fetchedModelsByKey.value[`${cid}:image`],
      video: fetchedModelsByKey.value[`${cid}:video`],
    }
  })

  const fetchingModality = computed<Record<ModelModality, boolean>>(() => {
    const cid = activeConnectionId.value
    return {
      text: Boolean(cid && fetchingByKey.value[`${cid}:text`]),
      image: Boolean(cid && fetchingByKey.value[`${cid}:image`]),
      video: Boolean(cid && fetchingByKey.value[`${cid}:video`]),
    }
  })

  const batchProbingModality = computed<Record<ModelModality, boolean>>(() => {
    const cid = activeConnectionId.value
    return {
      text: Boolean(cid && batchProbingByKey.value[`${cid}:text`]),
      image: Boolean(cid && batchProbingByKey.value[`${cid}:image`]),
      video: Boolean(cid && batchProbingByKey.value[`${cid}:video`]),
    }
  })

  const modelProbing = computed<Record<string, boolean>>(() => {
    const cid = activeConnectionId.value
    if (!cid) return {}
    const prefix = `${cid}:`
    const scoped: Record<string, boolean> = {}
    for (const [key, val] of Object.entries(modelProbingByKey.value)) {
      if (val && key.startsWith(prefix)) {
        scoped[key.slice(prefix.length)] = true
      }
    }
    return scoped
  })

  const modelProbeResults = computed<Record<string, ModelRowProbeResult>>(() => {
    const cid = activeConnectionId.value
    if (!cid) return {}
    const prefix = `${cid}:`
    const scoped: Record<string, ModelRowProbeResult> = {}
    for (const [key, val] of Object.entries(modelProbeResultsByKey.value)) {
      if (key.startsWith(prefix)) {
        scoped[key.slice(prefix.length)] = val
      }
    }
    return scoped
  })

  const activeTestingConnectionIds = computed<Set<string>>(() => {
    const ids = new Set<string>()
    for (const [cid, active] of Object.entries(probingConnectionById.value)) {
      if (active) ids.add(cid)
    }
    for (const [cid, active] of Object.entries(detectingProtocolById.value)) {
      if (active) ids.add(cid)
    }
    for (const [key, active] of Object.entries(batchProbingByKey.value)) {
      if (active) ids.add(key.split(':')[0])
    }
    for (const [key, active] of Object.entries(modelProbingByKey.value)) {
      if (active) ids.add(key.split(':')[0])
    }
    return ids
  })

  function setConnectionProbing(connectionId: string, value: boolean) {
    probingConnectionById.value = { ...probingConnectionById.value, [connectionId]: value }
  }

  function setConnectionProbeResult(connectionId: string, value: ConnectionProbeResult | null) {
    connectionProbeResultById.value = { ...connectionProbeResultById.value, [connectionId]: value }
  }

  function setDetectingProtocol(connectionId: string, value: boolean) {
    detectingProtocolById.value = { ...detectingProtocolById.value, [connectionId]: value }
  }

  function setProtocolDetectResult(connectionId: string, value: ProtocolDetectionResult | null) {
    protocolDetectResultById.value = { ...protocolDetectResultById.value, [connectionId]: value }
  }

  function setModelProbing(connectionId: string, rowKey: string, value: boolean) {
    modelProbingByKey.value = { ...modelProbingByKey.value, [`${connectionId}:${rowKey}`]: value }
  }

  function setModelProbeResult(connectionId: string, rowKey: string, value: ModelRowProbeResult) {
    modelProbeResultsByKey.value = { ...modelProbeResultsByKey.value, [`${connectionId}:${rowKey}`]: value }
  }

  function setBatchProbing(connectionId: string, modality: ModelModality, value: boolean) {
    batchProbingByKey.value = { ...batchProbingByKey.value, [`${connectionId}:${modality}`]: value }
  }

  function setFetching(connectionId: string, modality: ModelModality, value: boolean) {
    fetchingByKey.value = { ...fetchingByKey.value, [`${connectionId}:${modality}`]: value }
  }

  function setFetchedModels(connectionId: string, modality: ModelModality, options: ModelOptionItem[]) {
    fetchedModelsByKey.value = { ...fetchedModelsByKey.value, [`${connectionId}:${modality}`]: options }
  }

  function setLocalApiKeyRequired(connectionId: string, value: boolean) {
    localApiKeyRequiredById.value = { ...localApiKeyRequiredById.value, [connectionId]: value }
  }

  function clearConnectionTransientState(connectionId: string) {
    const prefix = `${connectionId}:`

    const nextConnRes = { ...connectionProbeResultById.value }
    delete nextConnRes[connectionId]
    connectionProbeResultById.value = nextConnRes

    const nextProtoRes = { ...protocolDetectResultById.value }
    delete nextProtoRes[connectionId]
    protocolDetectResultById.value = nextProtoRes

    const nextApiKeyReq = { ...localApiKeyRequiredById.value }
    delete nextApiKeyReq[connectionId]
    localApiKeyRequiredById.value = nextApiKeyReq

    const nextModelRes: Record<string, ModelRowProbeResult> = {}
    for (const [k, v] of Object.entries(modelProbeResultsByKey.value)) {
      if (!k.startsWith(prefix)) nextModelRes[k] = v
    }
    modelProbeResultsByKey.value = nextModelRes

    const nextFetched: Record<string, ModelOptionItem[]> = {}
    for (const [k, v] of Object.entries(fetchedModelsByKey.value)) {
      if (!k.startsWith(prefix)) nextFetched[k] = v
    }
    fetchedModelsByKey.value = nextFetched
  }

  return {
    probingConnection,
    connectionProbeResult,
    detectingProtocol,
    protocolDetectResult,
    localApiKeyRequired,
    fetchedModels,
    fetchingModality,
    batchProbingModality,
    modelProbing,
    modelProbeResults,
    activeTestingConnectionIds,
    setConnectionProbing,
    setConnectionProbeResult,
    setDetectingProtocol,
    setProtocolDetectResult,
    setModelProbing,
    setModelProbeResult,
    setBatchProbing,
    setFetching,
    setFetchedModels,
    setLocalApiKeyRequired,
    clearConnectionTransientState,
  }
}
