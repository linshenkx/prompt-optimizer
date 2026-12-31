import { computed, ref, type Ref } from 'vue'
import {
  VIDEO_PROVIDERS,
  discoverLocalServices,
  fetchLocalServiceModels,
  getAdapterIdForFamily,
  getProviderFamilySpec,
  listVideoModelPresets,
  resolveEffectiveEndpoint,
  type ConnectionProbeResult,
  type EnabledModelEntry,
  type LocalServiceResult,
  type ModalityCapability,
  type ModalityProbeStatus,
  type ModelModality,
  type ProviderConnection,
  type ProviderFamilyId,
} from '@prompt-optimizer/core'
import type { AppServices } from '../../types/services'
import { isVideoExtension } from '../../stores/session/useVideoCreateSession'
import { discoverChromeBuiltIn, normalizeLocalServiceAddress } from '../../utils/local-model-discovery'

export interface ModelOptionItem {
  value: string
  label: string
}

function clonePlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

export function notifyAllModelWorkspacesUpdated() {
  if (typeof window === 'undefined') return
  for (const eventName of [
    'basic-workspace-refresh-text-models',
    'pro-workspace-refresh-text-models',
    'image-workspace-refresh-text-models',
    'image-workspace-refresh-image-models',
    'video-workspace-refresh-models',
  ]) {
    window.dispatchEvent(new CustomEvent(eventName))
  }
}

function generateLegacyId(modality: ModelModality, adapterId: string): string {
  const clean = adapterId.replace(/[^a-z0-9]/gi, '_')
  const suffix = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
  if (modality === 'text') return `text_${clean}_${suffix}`
  if (modality === 'image') return `config_${suffix}`
  return `video_${suffix}`
}

export function useProviderConnectionManager(servicesRef: Ref<AppServices | null>) {
  const connections = ref<ProviderConnection[]>([])
  const loading = ref(false)
  const selectedId = ref<string | null>(null)
  const draft = ref<ProviderConnection | null>(null)
  const originalSnapshot = ref<string>('')
  const saving = ref(false)
  const probingConnection = ref(false)
  const connectionProbeResult = ref<ConnectionProbeResult | null>(null)
  const modalityProbing = ref<Record<ModelModality, boolean>>({ text: false, image: false, video: false })
  const modalityProbeResults = ref<Partial<Record<ModelModality, ModalityProbeStatus>>>({})
  const fetchedModels = ref<Partial<Record<ModelModality, ModelOptionItem[]>>>({})
  const fetchingModality = ref<Record<ModelModality, boolean>>({ text: false, image: false, video: false })
  const discoveredServices = ref<LocalServiceResult[]>([])
  const isDiscovering = ref(false)
  const isExtension = isVideoExtension()

  const isDirty = computed(() => {
    if (!draft.value) return false
    return JSON.stringify(draft.value) !== originalSnapshot.value
  })

  const selectedConnection = computed(() =>
    connections.value.find((c) => c.id === selectedId.value) ?? null,
  )

  function clearProbeState() {
    connectionProbeResult.value = null
    modalityProbeResults.value = {}
    fetchedModels.value = {}
  }

  async function loadConnections() {
    const mgr = servicesRef.value?.providerConnectionManager
    if (!mgr) return
    loading.value = true
    try {
      await mgr.ensureInitialized()
      connections.value = await mgr.listConnections()
      if (selectedId.value) {
        const refreshed = connections.value.find((c) => c.id === selectedId.value)
        if (refreshed && !isDirty.value) {
          draft.value = clonePlain(refreshed)
          originalSnapshot.value = JSON.stringify(refreshed)
        } else if (!refreshed && !isDirty.value) {
          selectedId.value = connections.value[0]?.id ?? null
          selectConnection(selectedId.value)
        }
      } else if (connections.value.length > 0 && !draft.value) {
        selectConnection(connections.value[0].id)
      }
    } finally {
      loading.value = false
    }
  }

  function selectConnection(id: string | null) {
    selectedId.value = id
    clearProbeState()
    if (!id) {
      draft.value = null
      originalSnapshot.value = ''
      return
    }
    const found = connections.value.find((c) => c.id === id)
    if (!found) {
      draft.value = null
      originalSnapshot.value = ''
      return
    }
    draft.value = clonePlain(found)
    originalSnapshot.value = JSON.stringify(found)
  }

  async function selectByLegacyId(modality: ModelModality, legacyConfigId: string): Promise<boolean> {
    await loadConnections()
    for (const conn of connections.value) {
      const cap = conn.capabilities[modality]
      if (cap?.models.some((m) => m.legacyConfigId === legacyConfigId)) {
        selectConnection(conn.id)
        return true
      }
    }
    return false
  }

  function buildDefaultCapability(
    familyId: ProviderFamilyId,
    region: ProviderConnection['region'],
    modality: ModelModality,
  ): ModalityCapability | undefined {
    const adapterId = getAdapterIdForFamily(familyId, region, modality)
    if (!adapterId) return undefined
    const services = servicesRef.value
    const models: EnabledModelEntry[] = []
    let defaultModelId: string | undefined

    if (modality === 'text' && services?.textAdapterRegistry) {
      try {
        const staticModels = services.textAdapterRegistry.getStaticModels(adapterId)
        if (staticModels[0]) {
          defaultModelId = staticModels[0].id
          models.push({
            legacyConfigId: generateLegacyId('text', adapterId),
            modelId: staticModels[0].id,
            displayName: staticModels[0].name,
            enabled: true,
          })
        }
      } catch {
        // Dynamic-only provider (e.g. ollama / magpie)
      }
    } else if (modality === 'image' && services?.imageAdapterRegistry) {
      try {
        const staticModels = services.imageAdapterRegistry.getStaticModels(adapterId)
        if (staticModels[0]) {
          defaultModelId = staticModels[0].id
          models.push({
            legacyConfigId: generateLegacyId('image', adapterId),
            modelId: staticModels[0].id,
            displayName: staticModels[0].name,
            enabled: true,
          })
        }
      } catch {
        // Dynamic-only provider
      }
    } else if (modality === 'video') {
      const videoProvider = VIDEO_PROVIDERS[adapterId as keyof typeof VIDEO_PROVIDERS]
      if (videoProvider) {
        defaultModelId = videoProvider.defaultModelId
        const preset = listVideoModelPresets(videoProvider.id).find((p) => p.id === videoProvider.defaultModelId)
        models.push({
          legacyConfigId: generateLegacyId('video', adapterId),
          modelId: videoProvider.defaultModelId,
          displayName: preset?.name || videoProvider.defaultModelId,
          enabled: true,
        })
      }
    }

    return {
      modality,
      enabled: true,
      adapterId,
      models,
      ...(defaultModelId ? { defaultModelId } : {}),
    }
  }

  function startNewConnection(
    familyId: ProviderFamilyId,
    options?: {
      name?: string
      baseURL?: string
      localServiceKind?: LocalServiceResult['kind']
      preferredModality?: ModelModality
    },
  ) {
    const spec = getProviderFamilySpec(familyId)
    const now = Date.now()
    const suffix = `${now}_${Math.random().toString(36).slice(2, 6)}`
    const id = familyId === 'chrome-built-in'
      ? 'conn_chrome_built_in'
      : `conn_${familyId.replace(/[^a-z0-9]/gi, '_')}_${suffix}`

    const capabilities: ProviderConnection['capabilities'] = {}
    for (const modality of spec.supportedModalities) {
      if (modality === 'video' && isExtension) continue
      // For generic openai-compatible / local-gateway, default to text only unless image requested
      if (
        (familyId === 'openai-compatible' || familyId === 'local-gateway') &&
        modality === 'image' &&
        options?.preferredModality !== 'image'
      ) {
        continue
      }
      const cap = buildDefaultCapability(familyId, spec.defaultRegion, modality)
      if (!cap) continue
      if (modality === 'text' && options?.localServiceKind) {
        cap.meta = { ...(cap.meta ?? {}), localServiceKind: options.localServiceKind }
      }
      if (modality === 'text') capabilities.text = cap as ModalityCapability<'text'>
      if (modality === 'image') capabilities.image = cap as ModalityCapability<'image'>
      if (modality === 'video') capabilities.video = cap as ModalityCapability<'video'>
    }

    const nextDraft: ProviderConnection = {
      id,
      familyId,
      name: options?.name || spec.name,
      enabled: true,
      region: spec.defaultRegion,
      ...(options?.baseURL ? { baseURL: options.baseURL } : {}),
      authKind: spec.authKind,
      auth: spec.requiresApiKey ? { apiKey: '' } : {},
      activationState: {
        source: options?.localServiceKind ? 'local-discovery' : 'user',
        userConfigured: true,
      },
      capabilities,
      createdAt: now,
      updatedAt: now,
    }

    selectedId.value = id
    draft.value = nextDraft
    originalSnapshot.value = ''
    clearProbeState()
  }

  function startFromLocalService(service: LocalServiceResult) {
    if (service.kind === 'ollama') {
      startNewConnection('ollama', { name: service.name || 'Ollama', baseURL: service.baseURL, localServiceKind: 'ollama' })
      return
    }
    if (service.kind === 'magpie') {
      startNewConnection('magpie', { name: service.name || 'Magpie', baseURL: service.baseURL, localServiceKind: 'magpie' })
      return
    }
    startNewConnection('local-gateway', {
      name: service.name,
      baseURL: service.baseURL,
      localServiceKind: service.kind,
    })
  }

  function discardDraft() {
    if (!selectedId.value) {
      draft.value = null
      originalSnapshot.value = ''
      return
    }
    const existing = connections.value.find((c) => c.id === selectedId.value)
    if (existing) {
      draft.value = clonePlain(existing)
      originalSnapshot.value = JSON.stringify(existing)
    } else {
      selectedId.value = connections.value[0]?.id ?? null
      selectConnection(selectedId.value)
    }
    clearProbeState()
  }

  async function saveDraft(): Promise<ProviderConnection | null> {
    const mgr = servicesRef.value?.providerConnectionManager
    if (!mgr || !draft.value) return null
    saving.value = true
    try {
      const saved = await mgr.saveConnection(clonePlain(draft.value))
      await loadConnections()
      selectConnection(saved.id)
      notifyAllModelWorkspacesUpdated()
      return saved
    } finally {
      saving.value = false
    }
  }

  async function toggleConnectionEnabled(id: string, enabled: boolean) {
    const mgr = servicesRef.value?.providerConnectionManager
    if (!mgr) return
    await mgr.setConnectionEnabled(id, enabled)
    await loadConnections()
    notifyAllModelWorkspacesUpdated()
  }

  async function cloneSelected(): Promise<ProviderConnection | null> {
    const mgr = servicesRef.value?.providerConnectionManager
    if (!mgr || !selectedId.value) return null
    const cloned = await mgr.cloneConnection(selectedId.value)
    await loadConnections()
    selectConnection(cloned.id)
    notifyAllModelWorkspacesUpdated()
    return cloned
  }

  async function deleteSelected(): Promise<boolean> {
    const mgr = servicesRef.value?.providerConnectionManager
    if (!mgr || !selectedId.value) return false
    const targetId = selectedId.value
    await mgr.deleteConnection(targetId)
    selectedId.value = null
    draft.value = null
    originalSnapshot.value = ''
    await loadConnections()
    notifyAllModelWorkspacesUpdated()
    return true
  }

  async function probeDraftConnection(): Promise<ConnectionProbeResult | null> {
    const probe = servicesRef.value?.connectionProbeService
    if (!probe || !draft.value) return null
    probingConnection.value = true
    try {
      const result = await probe.testConnectionDraft(clonePlain(draft.value))
      connectionProbeResult.value = result
      return result
    } finally {
      probingConnection.value = false
    }
  }

  async function probeDraftModality(modality: ModelModality, modelId?: string): Promise<ModalityProbeStatus | null> {
    const probe = servicesRef.value?.connectionProbeService
    if (!probe || !draft.value) return null
    modalityProbing.value[modality] = true
    try {
      const result = await probe.testModalityDraft(clonePlain(draft.value), modality, modelId)
      modalityProbeResults.value = { ...modalityProbeResults.value, [modality]: result }
      return result
    } finally {
      modalityProbing.value[modality] = false
    }
  }

  function getStaticModelOptions(modality: ModelModality): ModelOptionItem[] {
    if (!draft.value) return []
    const cap = draft.value.capabilities[modality]
    const adapterId = cap?.adapterId || getAdapterIdForFamily(draft.value.familyId, draft.value.region, modality)
    if (!adapterId) return []
    const services = servicesRef.value
    if (modality === 'text' && services?.textAdapterRegistry) {
      try {
        return services.textAdapterRegistry.getStaticModels(adapterId).map((m) => ({ value: m.id, label: m.name }))
      } catch {
        return []
      }
    }
    if (modality === 'image' && services?.imageAdapterRegistry) {
      try {
        return services.imageAdapterRegistry.getStaticModels(adapterId).map((m) => ({ value: m.id, label: m.name }))
      } catch {
        return []
      }
    }
    if (modality === 'video') {
      const presets = listVideoModelPresets(adapterId as keyof typeof VIDEO_PROVIDERS)
      return presets.map((p) => ({ value: p.id, label: p.name }))
    }
    return []
  }

  async function fetchDynamicModels(modality: ModelModality): Promise<ModelOptionItem[]> {
    if (!draft.value) return []
    const services = servicesRef.value
    const cap = draft.value.capabilities[modality]
    if (!cap || !services) return []

    fetchingModality.value[modality] = true
    try {
      const endpoint = resolveEffectiveEndpoint(draft.value, modality)
      let options: ModelOptionItem[] = []

      if (modality === 'text') {
        if (
          draft.value.familyId === 'ollama' ||
          draft.value.familyId === 'magpie' ||
          draft.value.familyId === 'local-gateway'
        ) {
          const kind = cap.meta?.localServiceKind ?? (draft.value.familyId === 'ollama' ? 'ollama' : draft.value.familyId === 'magpie' ? 'magpie' : 'litellm')
          const localApi = (window as any)?.electronAPI?.localServices
          const list = localApi?.fetchModels
            ? await localApi.fetchModels({ kind, baseURL: endpoint.baseURL, apiKey: endpoint.apiKey || undefined })
            : await fetchLocalServiceModels({ kind, baseURL: endpoint.baseURL, apiKey: endpoint.apiKey || undefined })
          options = list.map((m: { id: string; name?: string }) => ({ value: m.id, label: m.name || m.id }))
        } else {
          const list = await services.llmService.fetchModelList(cap.adapterId, {
            providerId: cap.adapterId,
            connectionConfig: {
              apiKey: endpoint.apiKey,
              baseURL: endpoint.baseURL,
              ...(endpoint.accountId ? { accountId: endpoint.accountId } : {}),
              ...(endpoint.customHeaders ? { customHeaders: endpoint.customHeaders } : {}),
            },
          } as any)
          options = list.map((m) => ({ value: m.value, label: m.label }))
        }
      } else if (modality === 'image' && services.imageService) {
        const list = await services.imageService.getDynamicModels(cap.adapterId, {
          apiKey: endpoint.apiKey,
          baseURL: endpoint.baseURL,
          ...(endpoint.accountId ? { accountId: endpoint.accountId } : {}),
        })
        options = list.map((m) => ({ value: m.id, label: m.name || m.id }))
      }

      fetchedModels.value = { ...fetchedModels.value, [modality]: options }
      return options
    } finally {
      fetchingModality.value[modality] = false
    }
  }

  async function scanLocalServices() {
    isDiscovering.value = true
    try {
      const electronLocal = (window as any)?.electronAPI?.localServices
      const [localRes, chromeRes] = await Promise.allSettled([
        electronLocal?.discover ? electronLocal.discover({}) : discoverLocalServices({}),
        discoverChromeBuiltIn(),
      ])

      const found: LocalServiceResult[] = []
      if (localRes.status === 'fulfilled' && Array.isArray(localRes.value)) {
        for (const svc of localRes.value) {
          if (svc.kind === 'lmstudio' || svc.kind === 'cc-switch') continue
          if (svc.status === 'ready' || svc.status === 'unauthorized') {
            found.push(svc)
          }
        }
      }
      if (chromeRes.status === 'fulfilled' && chromeRes.value) {
        // Keep Chrome Built-in discoverable when not already configured
        const hasChrome = connections.value.some((c) => c.familyId === 'chrome-built-in')
        if (!hasChrome) {
          found.push({
            kind: 'ollama',
            name: 'Chrome Built-in AI',
            baseURL: 'chrome-built-in://local',
            status: 'ready',
            models: [],
          })
        }
      }

      // Deduplicate against already-configured local connections
      const configuredAddresses = new Set<string>()
      for (const conn of connections.value) {
        if (conn.familyId === 'ollama' || conn.familyId === 'magpie' || conn.familyId === 'local-gateway') {
          const ep = resolveEffectiveEndpoint(conn, 'text')
          if (ep.baseURL) configuredAddresses.add(normalizeLocalServiceAddress(ep.baseURL))
        }
      }

      discoveredServices.value = found.filter((svc) => {
        if (svc.baseURL === 'chrome-built-in://local') return true
        return !configuredAddresses.has(normalizeLocalServiceAddress(svc.baseURL))
      })
    } finally {
      isDiscovering.value = false
    }
  }

  return {
    connections,
    loading,
    selectedId,
    selectedConnection,
    draft,
    isDirty,
    saving,
    probingConnection,
    connectionProbeResult,
    modalityProbing,
    modalityProbeResults,
    fetchedModels,
    fetchingModality,
    discoveredServices,
    isDiscovering,
    isExtension,
    loadConnections,
    selectConnection,
    selectByLegacyId,
    buildDefaultCapability,
    startNewConnection,
    startFromLocalService,
    discardDraft,
    saveDraft,
    toggleConnectionEnabled,
    cloneSelected,
    deleteSelected,
    probeDraftConnection,
    probeDraftModality,
    getStaticModelOptions,
    fetchDynamicModels,
    scanLocalServices,
    generateLegacyId,
  }
}
