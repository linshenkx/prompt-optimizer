import { computed, ref, type Ref } from 'vue'
import {
  VIDEO_PROVIDERS,
  applyCustomProtocolToConnection,
  detectCustomProtocolDraft,
  discoverLocalServices,
  fetchLocalServiceModels,
  getAdapterIdForFamily,
  getProviderFamilySpec,
  getVideoModelSpec,
  listVideoModelPresets,
  resolveEffectiveEndpoint,
  resolveTextModelParameterDefinitions,
  type ConnectionProbeResult,
  type CustomProtocolKind,
  type EnabledModelEntry,
  type ImageParameterDefinition,
  type LocalServiceResult,
  type ModalityCapability,
  type ModalityProbeStatus,
  type ModelModality,
  type ParameterDefinition,
  type ProtocolDetectionResult,
  type ProviderConnection,
  type ProviderFamilyId,
} from '@prompt-optimizer/core'
import type { AppServices } from '../../types/services'
import { isVideoExtension } from '../../stores/session/useVideoCreateSession'
import { discoverChromeBuiltIn, normalizeLocalServiceAddress } from '../../utils/local-model-discovery'
import type { ModelCapabilityBadge, ModelRowProbeResult } from './ModalityModelRow.vue'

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

export function generateLegacyId(modality: ModelModality, adapterId: string): string {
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
  const detectingProtocol = ref(false)
  const protocolDetectResult = ref<ProtocolDetectionResult | null>(null)
  const modelProbing = ref<Record<string, boolean>>({})
  const modelProbeResults = ref<Record<string, ModelRowProbeResult>>({})
  const batchProbingModality = ref<Record<ModelModality, boolean>>({ text: false, image: false, video: false })
  const fetchedModels = ref<Partial<Record<ModelModality, ModelOptionItem[]>>>({})
  const fetchingModality = ref<Record<ModelModality, boolean>>({ text: false, image: false, video: false })
  const localApiKeyRequired = ref(false)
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

  function clearTransientState() {
    connectionProbeResult.value = null
    protocolDetectResult.value = null
    modelProbeResults.value = {}
    modelProbing.value = {}
    batchProbingModality.value = { text: false, image: false, video: false }
    fetchedModels.value = {}
    localApiKeyRequired.value = false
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
          const next = connections.value.find((c) => !isUntouchedChromePlaceholder(c)) ?? connections.value[0]
          selectConnection(next?.id ?? null)
        }
      } else if (connections.value.length > 0 && !draft.value) {
        const firstVisible = connections.value.find((c) => !isUntouchedChromePlaceholder(c)) ?? connections.value[0]
        if (firstVisible) selectConnection(firstVisible.id)
      }
    } finally {
      loading.value = false
    }
  }

  function isUntouchedChromePlaceholder(conn: ProviderConnection): boolean {
    return (
      conn.familyId === 'chrome-built-in' &&
      !conn.enabled &&
      !conn.activationState?.userConfigured
    )
  }

  function selectConnection(id: string | null) {
    selectedId.value = id
    clearTransientState()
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
            enabled: true,
          })
        }
      } catch {
        // Dynamic-only provider
      }
    } else if (modality === 'image' && services?.imageAdapterRegistry) {
      try {
        const staticModels = services.imageAdapterRegistry.getStaticModels(adapterId)
        if (staticModels[0]) {
          defaultModelId = staticModels[0].id
          models.push({
            legacyConfigId: generateLegacyId('image', adapterId),
            modelId: staticModels[0].id,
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
        models.push({
          legacyConfigId: generateLegacyId('video', adapterId),
          modelId: videoProvider.defaultModelId,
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
    if (familyId === 'chrome-built-in') {
      const existing = connections.value.find((c) => c.familyId === 'chrome-built-in')
      if (existing) {
        selectConnection(existing.id)
        if (draft.value) {
          draft.value.activationState = { ...draft.value.activationState, userConfigured: true }
        }
        return
      }
    }

    const spec = getProviderFamilySpec(familyId)
    const now = Date.now()
    const suffix = `${now}_${Math.random().toString(36).slice(2, 6)}`
    const id = familyId === 'chrome-built-in'
      ? 'conn_chrome_built_in'
      : `conn_${familyId.replace(/[^a-z0-9]/gi, '_')}_${suffix}`

    const capabilities: ProviderConnection['capabilities'] = {}
    for (const modality of spec.supportedModalities) {
      if (modality === 'video' && isExtension) continue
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
    clearTransientState()
  }

  function startFromLocalService(service: LocalServiceResult) {
    if (service.baseURL === 'chrome-built-in://local') {
      startNewConnection('chrome-built-in')
      return
    }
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
      const first = connections.value.find((c) => !isUntouchedChromePlaceholder(c)) ?? connections.value[0]
      selectConnection(first?.id ?? null)
    }
    clearTransientState()
  }

  async function saveDraft(): Promise<ProviderConnection | null> {
    const mgr = servicesRef.value?.providerConnectionManager
    if (!mgr || !draft.value) return null
    saving.value = true
    try {
      const payload = clonePlain(draft.value)
      payload.activationState = {
        ...payload.activationState,
        userConfigured: true,
      }
      const saved = await mgr.saveConnection(payload)
      await loadConnections()
      selectConnection(saved.id)
      notifyAllModelWorkspacesUpdated()
      return saved
    } finally {
      saving.value = false
    }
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

  async function toggleConnectionEnabled(id: string, enabled: boolean): Promise<void> {
    const mgr = servicesRef.value?.providerConnectionManager
    if (!mgr) return
    await mgr.setConnectionEnabled(id, enabled)
    await loadConnections()
    notifyAllModelWorkspacesUpdated()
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

  function resolveImageTestType(adapterId: string, modelId: string, entry?: EnabledModelEntry): 'text2image' | 'image2image' {
    const snapshotCaps = (entry?.modelMetaSnapshot as { capabilities?: { text2image?: boolean; image2image?: boolean } } | undefined)?.capabilities
    let caps = snapshotCaps
    if (!caps && servicesRef.value?.imageAdapterRegistry) {
      try {
        caps = servicesRef.value.imageAdapterRegistry.getStaticModels(adapterId).find((m) => m.id === modelId)?.capabilities
      } catch {
        // ignore
      }
    }
    if (caps && !caps.text2image && caps.image2image) return 'image2image'
    return 'text2image'
  }

  async function probeDraftModel(modality: ModelModality, entry: EnabledModelEntry): Promise<ModelRowProbeResult | null> {
    const probe = servicesRef.value?.connectionProbeService
    if (!probe || !draft.value) return null
    const probeKey = `${modality}:${entry.legacyConfigId}`
    modelProbing.value = { ...modelProbing.value, [probeKey]: true }
    try {
      const result: ModalityProbeStatus = await probe.testModalityDraft(clonePlain(draft.value), modality, entry.modelId)
      const cap = draft.value.capabilities[modality]
      const enriched: ModelRowProbeResult = {
        ...result,
        ...(modality === 'image' && cap ? { testType: resolveImageTestType(cap.adapterId, entry.modelId, entry) } : {}),
      }
      modelProbeResults.value = { ...modelProbeResults.value, [probeKey]: enriched }
      return enriched
    } finally {
      modelProbing.value = { ...modelProbing.value, [probeKey]: false }
    }
  }

  async function probeAllDraftModels(modality: ModelModality): Promise<{ passed: number; total: number }> {
    if (!draft.value) return { passed: 0, total: 0 }
    const cap = draft.value.capabilities[modality]
    if (!cap) return { passed: 0, total: 0 }
    const targets = cap.models.filter((m) => m.enabled)
    if (targets.length === 0) return { passed: 0, total: 0 }
    batchProbingModality.value = { ...batchProbingModality.value, [modality]: true }
    let passed = 0
    try {
      for (const entry of targets) {
        const res = await probeDraftModel(modality, entry)
        if (res?.ok) passed += 1
      }
      return { passed, total: targets.length }
    } finally {
      batchProbingModality.value = { ...batchProbingModality.value, [modality]: false }
    }
  }

  function applyCustomProtocol(protocol: CustomProtocolKind, normalizedBaseURL?: string) {
    if (!draft.value) return
    draft.value = applyCustomProtocolToConnection(clonePlain(draft.value), protocol, normalizedBaseURL)
  }

  async function detectDraftProtocol(probeModelId?: string): Promise<ProtocolDetectionResult | null> {
    const probe = servicesRef.value?.connectionProbeService
    if (!probe || !draft.value) return null
    detectingProtocol.value = true
    protocolDetectResult.value = null
    try {
      const result = await detectCustomProtocolDraft(clonePlain(draft.value), probe, { probeModelId })
      protocolDetectResult.value = result
      if (result.protocol && (result.ok || result.authRejected)) {
        applyCustomProtocol(result.protocol, result.normalizedBaseURL)
      }
      return result
    } finally {
      detectingProtocol.value = false
    }
  }

  function resolveModelParameterDefinitions(
    modality: ModelModality,
    adapterId: string,
    entry: EnabledModelEntry,
  ): readonly (ParameterDefinition | ImageParameterDefinition)[] {
    const services = servicesRef.value
    if (modality === 'text' && services?.textAdapterRegistry && draft.value) {
      try {
        const endpoint = resolveEffectiveEndpoint(draft.value, 'text')
        const adapter = services.textAdapterRegistry.getAdapter(adapterId)
        const staticModel = adapter.getModels().find((m) => m.id === entry.modelId)
        const modelMeta = staticModel ?? adapter.buildDefaultModel(entry.modelId)
        return resolveTextModelParameterDefinitions({
          providerId: adapterId,
          modelId: entry.modelId,
          connectionConfig: {
            apiKey: endpoint.apiKey,
            baseURL: endpoint.baseURL,
          },
          savedDefinitions: modelMeta.parameterDefinitions ?? [],
          registry: services.textAdapterRegistry,
        })
      } catch {
        return []
      }
    }
    if (modality === 'image' && services?.imageAdapterRegistry) {
      try {
        const adapter = services.imageAdapterRegistry.getAdapter(adapterId)
        const staticModel = adapter.getModels().find((m) => m.id === entry.modelId)
        return (staticModel ?? adapter.buildDefaultModel(entry.modelId)).parameterDefinitions ?? []
      } catch {
        return []
      }
    }
    return []
  }

  function resolveModelCapabilityBadges(
    modality: ModelModality,
    adapterId: string,
    entry: EnabledModelEntry,
    t: (key: string, params?: Record<string, unknown>) => string,
  ): ModelCapabilityBadge[] {
    const badges: ModelCapabilityBadge[] = []
    const services = servicesRef.value

    if (modality === 'text' && services?.textAdapterRegistry) {
      try {
        const model = services.textAdapterRegistry.getStaticModels(adapterId).find((m) => m.id === entry.modelId)
        const caps = model?.capabilities ?? (entry.modelMetaSnapshot as { capabilities?: { supportsTools?: boolean; supportsReasoning?: boolean } } | undefined)?.capabilities
        if (caps?.supportsTools) badges.push({ label: t('modelManager.capabilities.tools'), type: 'success' })
        if (caps?.supportsReasoning) badges.push({ label: t('modelManager.capabilities.reasoning'), type: 'warning' })
      } catch {
        // ignore
      }
    } else if (modality === 'image' && services?.imageAdapterRegistry) {
      try {
        const model = services.imageAdapterRegistry.getStaticModels(adapterId).find((m) => m.id === entry.modelId)
        const caps = (model?.capabilities ?? (entry.modelMetaSnapshot as { capabilities?: Record<string, boolean> } | undefined)?.capabilities) as Record<string, boolean> | undefined
        if (caps?.text2image) badges.push({ label: t('image.capability.text2image'), type: 'success' })
        if (caps?.image2image) badges.push({ label: t('image.capability.image2image'), type: 'info' })
        if (caps?.highResolution) badges.push({ label: t('image.capability.highResolution'), type: 'primary' })
      } catch {
        // ignore
      }
    } else if (modality === 'video') {
      const spec = getVideoModelSpec(entry.modelId, adapterId as keyof typeof VIDEO_PROVIDERS)
      if (spec) {
        const caps = spec.capabilities
        if (caps.text2video) badges.push({ label: t('video.textMode'), type: 'default' })
        if (caps.firstFrame) badges.push({ label: t(caps.firstLastFrame ? 'video.frameMode' : 'video.roles.first_frame'), type: 'default' })
        if (caps.maxReferenceImages > 0) badges.push({ label: t('video.referenceBadge', { n: caps.maxReferenceImages }), type: 'info' })
        if (caps.supportsCancel) badges.push({ label: t('video.cancel'), type: 'default' })
      }
    }

    return badges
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
      return listVideoModelPresets(adapterId as keyof typeof VIDEO_PROVIDERS).map((p) => ({ value: p.id, label: p.name }))
    }
    return []
  }

  async function fetchDynamicModels(modality: ModelModality): Promise<ModelOptionItem[]> {
    if (!draft.value) return []
    const services = servicesRef.value
    const cap = draft.value.capabilities[modality]
    if (!cap || !services) return []

    fetchingModality.value[modality] = true
    localApiKeyRequired.value = false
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
          try {
            const list = localApi?.fetchModels
              ? await localApi.fetchModels({ kind, baseURL: endpoint.baseURL, apiKey: endpoint.apiKey || undefined })
              : await fetchLocalServiceModels({ kind, baseURL: endpoint.baseURL, apiKey: endpoint.apiKey || undefined })
            options = (Array.isArray(list) ? list : [])
              .map((m: { value?: string; label?: string; id?: string; name?: string }) => {
                const value = (m.value ?? m.id ?? '').trim()
                const label = (m.label ?? m.name ?? value).trim()
                return { value, label }
              })
              .filter((m) => Boolean(m.value))
          } catch (err) {
            if (String((err as Error)?.message || err).includes('401')) {
              localApiKeyRequired.value = true
            }
            throw err
          }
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
        const hasConfiguredChrome = connections.value.some(
          (c) => c.familyId === 'chrome-built-in' && !isUntouchedChromePlaceholder(c),
        )
        if (!hasConfiguredChrome) {
          found.push({
            kind: 'ollama',
            name: 'Chrome Built-in AI',
            baseURL: 'chrome-built-in://local',
            status: 'ready',
            models: [],
          })
        }
      }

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
    detectingProtocol,
    protocolDetectResult,
    modelProbing,
    modelProbeResults,
    batchProbingModality,
    fetchedModels,
    fetchingModality,
    localApiKeyRequired,
    discoveredServices,
    isDiscovering,
    isExtension,
    isUntouchedChromePlaceholder,
    loadConnections,
    selectConnection,
    selectByLegacyId,
    buildDefaultCapability,
    startNewConnection,
    startFromLocalService,
    discardDraft,
    saveDraft,
    cloneSelected,
    deleteSelected,
    toggleConnectionEnabled,
    probeDraftConnection,
    probeDraftModel,
    probeAllDraftModels,
    applyCustomProtocol,
    detectDraftProtocol,
    resolveModelParameterDefinitions,
    resolveModelCapabilityBadges,
    getStaticModelOptions,
    fetchDynamicModels,
    scanLocalServices,
    generateLegacyId,
  }
}
