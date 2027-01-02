import { computed, ref, type Ref } from 'vue'
import {
  applyCustomProtocolToConnection,
  detectCustomProtocolDraft,
  discoverLocalServices,
  fetchLocalServiceModels,
  getAdapterIdForFamily,
  getDefaultVideoAdapterRegistry,
  getProviderFamilySpec,
  listVideoModelPresets,
  resolveEffectiveEndpoint,
  resolveTextModelParameterDefinitions,
  resolveVideoModelSpec,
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
  type TextModelConfig,
  type VideoProviderId,
} from '@prompt-optimizer/core'
import type { AppServices } from '../../types/services'
import { isVideoExtension } from '../../stores/session/useVideoCreateSession'
import { discoverChromeBuiltIn, normalizeLocalServiceAddress } from '../../utils/local-model-discovery'
import type { ModelCapabilityBadge, ModelRowProbeResult } from './ModalityModelRow.vue'
import {
  buildModelRowKey,
  useConnectionRuntimeState,
  type ModelOptionItem,
} from './useConnectionRuntimeState'

export type { ModelOptionItem }

interface ElectronLocalServicesBridge {
  discover?: (options?: Record<string, unknown>) => Promise<LocalServiceResult[]>
  fetchModels?: (options: {
    kind: string
    baseURL: string
    apiKey?: string
  }) => Promise<Array<{ value?: string; label?: string; id?: string; name?: string }>>
}

function getElectronLocalServices(): ElectronLocalServicesBridge | undefined {
  if (typeof window === 'undefined') return undefined
  return (window as Window & { electronAPI?: { localServices?: ElectronLocalServicesBridge } })
    .electronAPI?.localServices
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
  const discoveredServices = ref<LocalServiceResult[]>([])
  const isDiscovering = ref(false)
  const isExtension = isVideoExtension()

  const activeConnectionId = computed(() => draft.value?.id ?? '')
  const runtime = useConnectionRuntimeState(activeConnectionId)

  const isDirty = computed(() => {
    if (!draft.value) return false
    return JSON.stringify(draft.value) !== originalSnapshot.value
  })

  const selectedConnection = computed(() =>
    connections.value.find((c) => c.id === selectedId.value) ?? null,
  )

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
      const videoProvider = getDefaultVideoAdapterRegistry().getProvider(adapterId)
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
        (familyId === 'openai-compatible' || familyId === 'local-gateway' || familyId === 'magpie') &&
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
    const currentId = selectedId.value
    const existing = connections.value.find((c) => c.id === currentId)
    if (existing) {
      draft.value = clonePlain(existing)
      originalSnapshot.value = JSON.stringify(existing)
    } else {
      runtime.clearConnectionTransientState(currentId)
      const first = connections.value.find((c) => !isUntouchedChromePlaceholder(c)) ?? connections.value[0]
      selectConnection(first?.id ?? null)
    }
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
    runtime.clearConnectionTransientState(targetId)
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
    const targetId = draft.value.id
    const snapshot = clonePlain(draft.value)
    runtime.setConnectionProbing(targetId, true)
    try {
      const result = await probe.testConnectionDraft(snapshot)
      runtime.setConnectionProbeResult(targetId, result)
      return result
    } finally {
      runtime.setConnectionProbing(targetId, false)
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

  async function probeDraftModel(
    modality: ModelModality,
    entry: EnabledModelEntry,
    explicitSnapshot?: ProviderConnection,
  ): Promise<ModelRowProbeResult | null> {
    const probe = servicesRef.value?.connectionProbeService
    const targetDraft = explicitSnapshot ?? (draft.value ? clonePlain(draft.value) : null)
    if (!probe || !targetDraft) return null
    const targetId = targetDraft.id
    const rowKey = buildModelRowKey(modality, entry)
    runtime.setModelProbing(targetId, rowKey, true)
    try {
      const result: ModalityProbeStatus = await probe.testModalityDraft(targetDraft, modality, entry.modelId)
      const cap = targetDraft.capabilities[modality]
      const enriched: ModelRowProbeResult = {
        ...result,
        ...(modality === 'image' && cap ? { testType: resolveImageTestType(cap.adapterId, entry.modelId, entry) } : {}),
      }
      runtime.setModelProbeResult(targetId, rowKey, enriched)
      return enriched
    } finally {
      runtime.setModelProbing(targetId, rowKey, false)
    }
  }

  async function probeAllDraftModels(modality: ModelModality): Promise<{ passed: number; total: number }> {
    if (!draft.value) return { passed: 0, total: 0 }
    const snapshot = clonePlain(draft.value)
    const targetId = snapshot.id
    const cap = snapshot.capabilities[modality]
    if (!cap) return { passed: 0, total: 0 }
    const targets = cap.models.filter((m) => m.enabled)
    if (targets.length === 0) return { passed: 0, total: 0 }
    runtime.setBatchProbing(targetId, modality, true)
    let passed = 0
    try {
      for (const entry of targets) {
        const res = await probeDraftModel(modality, entry, snapshot)
        if (res?.ok) passed += 1
      }
      return { passed, total: targets.length }
    } finally {
      runtime.setBatchProbing(targetId, modality, false)
    }
  }

  function applyCustomProtocol(protocol: CustomProtocolKind, normalizedBaseURL?: string) {
    if (!draft.value) return
    draft.value = applyCustomProtocolToConnection(clonePlain(draft.value), protocol, normalizedBaseURL)
  }

  async function detectDraftProtocol(probeModelId?: string): Promise<ProtocolDetectionResult | null> {
    const probe = servicesRef.value?.connectionProbeService
    if (!probe || !draft.value) return null
    const targetId = draft.value.id
    const snapshot = clonePlain(draft.value)
    runtime.setDetectingProtocol(targetId, true)
    runtime.setProtocolDetectResult(targetId, null)
    try {
      const result = await detectCustomProtocolDraft(snapshot, probe, { probeModelId })
      runtime.setProtocolDetectResult(targetId, result)
      if (result.protocol && (result.ok || result.authRejected) && draft.value?.id === targetId) {
        applyCustomProtocol(result.protocol, result.normalizedBaseURL)
      }
      return result
    } finally {
      runtime.setDetectingProtocol(targetId, false)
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
      const spec = resolveVideoModelSpec(adapterId as VideoProviderId, entry.modelId)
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
      const videoRegistry = getDefaultVideoAdapterRegistry()
      return videoRegistry.hasProvider(adapterId)
        ? listVideoModelPresets(adapterId as VideoProviderId).map((p) => ({ value: p.id, label: p.name }))
        : []
    }
    return []
  }

  async function fetchDynamicModels(modality: ModelModality): Promise<ModelOptionItem[]> {
    if (!draft.value) return []
    const services = servicesRef.value
    const snapshot = clonePlain(draft.value)
    const targetId = snapshot.id
    const cap = snapshot.capabilities[modality]
    if (!cap || !services) return []

    runtime.setFetching(targetId, modality, true)
    runtime.setLocalApiKeyRequired(targetId, false)
    try {
      const endpoint = resolveEffectiveEndpoint(snapshot, modality)
      let options: ModelOptionItem[] = []

      if (modality === 'text') {
        if (
          snapshot.familyId === 'ollama' ||
          snapshot.familyId === 'magpie' ||
          snapshot.familyId === 'local-gateway'
        ) {
          const kind = cap.meta?.localServiceKind ?? (snapshot.familyId === 'ollama' ? 'ollama' : snapshot.familyId === 'magpie' ? 'magpie' : 'litellm')
          const localApi = getElectronLocalServices()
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
              runtime.setLocalApiKeyRequired(targetId, true)
            }
            throw err
          }
        } else {
          const customConfig: Partial<TextModelConfig> = {
            providerId: cap.adapterId,
            connectionConfig: {
              apiKey: endpoint.apiKey,
              baseURL: endpoint.baseURL,
              ...(endpoint.accountId ? { accountId: endpoint.accountId } : {}),
              ...(endpoint.customHeaders ? { customHeaders: endpoint.customHeaders } : {}),
            },
          }
          const list = await services.llmService.fetchModelList(cap.adapterId, customConfig)
          options = list.map((m) => ({ value: m.value, label: m.label }))
        }
      } else if (modality === 'image' && services.imageService) {
        const list = await services.imageService.getDynamicModels(cap.adapterId, {
          apiKey: endpoint.apiKey,
          baseURL: endpoint.baseURL,
          ...(endpoint.accountId ? { accountId: endpoint.accountId } : {}),
          ...(endpoint.customHeaders ? { customHeaders: endpoint.customHeaders } : {}),
        })
        options = list.map((m) => ({ value: m.id, label: m.name || m.id }))
      } else if (modality === 'video') {
        const videoRegistry = getDefaultVideoAdapterRegistry()
        if (videoRegistry.supportsDynamicModels(cap.adapterId)) {
          const list = await videoRegistry.getDynamicModels(cap.adapterId, {
            id: `draft_${cap.adapterId}`,
            providerId: cap.adapterId as VideoProviderId,
            name: snapshot.name,
            modelId: cap.defaultModelId || cap.models[0]?.modelId || '',
            baseURL: endpoint.baseURL,
            apiKey: endpoint.apiKey,
            enabled: true,
          })
          options = list.map((m) => ({ value: m.id, label: m.name || m.id }))
        }
      }

      runtime.setFetchedModels(targetId, modality, options)
      return options
    } finally {
      runtime.setFetching(targetId, modality, false)
    }
  }

  async function scanLocalServices() {
    isDiscovering.value = true
    try {
      const electronLocal = getElectronLocalServices()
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
    probingConnection: runtime.probingConnection,
    connectionProbeResult: runtime.connectionProbeResult,
    detectingProtocol: runtime.detectingProtocol,
    protocolDetectResult: runtime.protocolDetectResult,
    modelProbing: runtime.modelProbing,
    modelProbeResults: runtime.modelProbeResults,
    batchProbingModality: runtime.batchProbingModality,
    activeTestingConnectionIds: runtime.activeTestingConnectionIds,
    fetchedModels: runtime.fetchedModels,
    fetchingModality: runtime.fetchingModality,
    localApiKeyRequired: runtime.localApiKeyRequired,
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
