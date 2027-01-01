<template>
  <div
    class="provider-workbench"
    :class="{ 'provider-workbench--compact': isCompact }"
    data-testid="provider-connections-workbench"
  >
    <div v-if="!isCompact || mobileView === 'list'" class="workbench-left">
      <ProviderConnectionList
        :connections="mgr.connections.value"
        :selected-id="mgr.selectedId.value"
        :testing-connection-ids="mgr.activeTestingConnectionIds.value"
        :is-compact="isCompact"
        :is-extension="mgr.isExtension"
        :is-untouched-chrome-placeholder="mgr.isUntouchedChromePlaceholder"
        @select="handleSelectConnection"
        @modality-filter-change="handleSidebarModalityFilterChange"
      />
    </div>

    <div v-if="!isCompact || mobileView === 'detail'" class="workbench-right">
      <ProviderConnectionEditor
        v-if="mgr.draft.value"
        :draft="mgr.draft.value"
        :is-saved="isCurrentSaved"
        :is-dirty="mgr.isDirty.value"
        :saving="mgr.saving.value"
        :probing-connection="mgr.probingConnection.value"
        :connection-probe-result="mgr.connectionProbeResult.value"
        :detecting-protocol="mgr.detectingProtocol.value"
        :protocol-detect-result="mgr.protocolDetectResult.value"
        :model-probing="mgr.modelProbing.value"
        :model-probe-results="mgr.modelProbeResults.value"
        :batch-probing-modality="mgr.batchProbingModality.value"
        :fetched-models="mgr.fetchedModels.value"
        :fetching-modality="mgr.fetchingModality.value"
        :local-api-key-required="mgr.localApiKeyRequired.value"
        :preferred-modality="preferredEditorModality"
        :get-static-options="mgr.getStaticModelOptions"
        :get-parameter-definitions="mgr.resolveModelParameterDefinitions"
        :get-capability-badges="(m, a, e) => mgr.resolveModelCapabilityBadges(m, a, e, t)"
        :is-compact="isCompact"
        :is-extension="mgr.isExtension"
        @back="handleMobileBack"
        @save="handleSave"
        @discard="mgr.discardDraft()"
        @clone="handleClone"
        @delete="confirmDelete"
        @probe-connection="handleProbeConnection"
        @probe-model="handleProbeModel"
        @probe-all-models="handleProbeAllModels"
        @select-protocol="(p) => mgr.applyCustomProtocol(p)"
        @detect-protocol="handleDetectProtocol"
        @toggle-modality="handleToggleModality"
        @update-capability="handleUpdateCapability"
        @add-model="handleAddModel"
        @add-models="handleAddModels"
        @fetch-models="handleFetchModels"
      >
        <template #subscription-account>
          <ChatGPTSubscriptionAccount
            v-if="subscriptionRef?.account"
            v-bind="subscriptionRef.account"
            @action="subscriptionRef.onAccountAction($event)"
          />
        </template>
      </ProviderConnectionEditor>
      <div v-else class="workbench-empty">
        <p>{{ t('modelManager.providerModels.selectPrompt') }}</p>
        <NButton type="primary" size="small" @click="showPicker = true">
          {{ t('modelManager.providerModels.addConnection') }}
        </NButton>
      </div>
    </div>

    <ChatGPTSubscriptionConnection
      v-if="hasDesktopSubscription"
      ref="subscriptionRef"
      :active="active"
      :has-connection="hasSubscriptionConnection"
      @updated="handleSubscriptionUpdated"
      @availability="(val) => emit('subscriptionAvailability', val)"
    />

    <AddProviderConnectionPicker
      v-model:show="showPicker"
      :is-extension="mgr.isExtension"
      :has-desktop-subscription="hasDesktopSubscription"
      :discovered-services="mgr.discoveredServices.value"
      @pick="handlePickFamily"
      @pick-local="handleConnectLocal"
      @pick-subscription="openSubscription()"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, h, inject, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, useDialog } from 'naive-ui'
import {
  getProviderFamilySpec,
  isRunningInElectron,
  type EnabledModelEntry,
  type LocalServiceResult,
  type ModalityCapability,
  type ModelModality,
  type ProviderFamilyId,
} from '@prompt-optimizer/core'
import type { AppServices } from '../../types/services'
import { useWorkspaceLayout } from '../../composables/ui/useWorkspaceLayout'
import { useToast } from '../../composables/ui/useToast'
import { getI18nErrorMessage } from '../../utils/error'
import ProviderConnectionList from './ProviderConnectionList.vue'
import ProviderConnectionEditor from './ProviderConnectionEditor.vue'
import AddProviderConnectionPicker from './AddProviderConnectionPicker.vue'
import ChatGPTSubscriptionConnection from '../ChatGPTSubscriptionConnection.vue'
import ChatGPTSubscriptionAccount from '../ChatGPTSubscriptionAccount.vue'
import { notifyAllModelWorkspacesUpdated, useProviderConnectionManager } from './useProviderConnectionManager'

const props = defineProps<{
  active: boolean
}>()

const emit = defineEmits<{
  (e: 'modelsUpdated', id?: string): void
  (e: 'subscriptionAvailability', hasAccount: boolean): void
}>()

const { t } = useI18n()
const toast = useToast()
let dialog: ReturnType<typeof useDialog> | null = null
try {
  dialog = useDialog()
} catch {
  dialog = null
}
const { isCompact } = useWorkspaceLayout()
const services = inject<Ref<AppServices | null>>('services')!
const mgr = useProviderConnectionManager(services)

const showPicker = ref(false)
const mobileView = ref<'list' | 'detail'>('list')
const preferredNewModality = ref<ModelModality | undefined>(undefined)
const preferredEditorModality = ref<ModelModality | undefined>(undefined)
const sidebarModalityFilter = ref<'all' | ModelModality>('all')
const subscriptionRef = ref<InstanceType<typeof ChatGPTSubscriptionConnection> | null>(null)
const hasDesktopSubscription = typeof window !== 'undefined' && Boolean(window.electronAPI?.chatgptSubscription)
const isElectron = isRunningInElectron()

const isCurrentSaved = computed(() =>
  Boolean(mgr.selectedId.value && mgr.connections.value.some((c) => c.id === mgr.selectedId.value)),
)

const hasSubscriptionConnection = computed(() =>
  mgr.connections.value.some((c) => c.familyId === 'chatgpt-subscription'),
)

watch(
  () => props.active,
  async (active) => {
    if (active) {
      await mgr.loadConnections()
      void mgr.scanLocalServices()
    }
  },
  { immediate: true },
)

function confirmDiscardIfDirty(): Promise<boolean> {
  if (!mgr.isDirty.value) return Promise.resolve(true)
  if (!dialog) {
    mgr.discardDraft()
    return Promise.resolve(true)
  }
  return new Promise((resolve) => {
    dialog!.warning({
      title: t('modelManager.providerModels.unsavedChangesTitle'),
      content: t('modelManager.providerModels.unsavedChangesConfirm'),
      positiveText: t('modelManager.providerModels.discardChanges'),
      negativeText: t('modelManager.providerModels.keepEditing'),
      onPositiveClick: () => {
        mgr.discardDraft()
        resolve(true)
      },
      onNegativeClick: () => resolve(false),
      onClose: () => resolve(false),
    })
  })
}

function confirmCorsIfNeeded(modality?: ModelModality): Promise<boolean> {
  if (isElectron || !mgr.draft.value) return Promise.resolve(true)
  const spec = getProviderFamilySpec(mgr.draft.value.familyId)
  if (!spec.corsRestricted) return Promise.resolve(true)

  const restricted = modality
    ? Boolean(spec.corsRestricted[modality])
    : (['text', 'image', 'video'] as const).some(
      (m) => Boolean(spec.corsRestricted?.[m] && mgr.draft.value?.capabilities[m]?.enabled),
    )
  if (!restricted || !dialog) return Promise.resolve(true)

  return new Promise((resolve) => {
    dialog!.warning({
      title: t('modelManager.corsRestrictedTag'),
      content: () =>
        h(
          'div',
          { style: 'white-space: pre-line;' },
          t('modelManager.corsRestrictedConfirm', { provider: mgr.draft.value?.name || spec.name }),
        ),
      positiveText: t('common.confirm'),
      negativeText: t('common.cancel'),
      onPositiveClick: () => resolve(true),
      onNegativeClick: () => resolve(false),
      onClose: () => resolve(false),
    })
  })
}

function handleSidebarModalityFilterChange(modality: 'all' | ModelModality) {
  sidebarModalityFilter.value = modality
  preferredEditorModality.value = modality === 'all' ? undefined : modality
}

async function handleSelectConnection(id: string) {
  if (id === mgr.selectedId.value) {
    if (isCompact.value) mobileView.value = 'detail'
    return
  }
  if (!(await confirmDiscardIfDirty())) return
  preferredEditorModality.value = sidebarModalityFilter.value === 'all' ? undefined : sidebarModalityFilter.value
  mgr.selectConnection(id)
  if (isCompact.value) {
    mobileView.value = 'detail'
  }
}

async function handleMobileBack() {
  if (!(await confirmDiscardIfDirty())) return
  mobileView.value = 'list'
}

async function handleConnectLocal(service: LocalServiceResult) {
  if (!(await confirmDiscardIfDirty())) return
  preferredEditorModality.value = 'text'
  mgr.startFromLocalService(service)
  if (isCompact.value) mobileView.value = 'detail'
}

async function handlePickFamily(familyId: ProviderFamilyId) {
  if (!(await confirmDiscardIfDirty())) return
  preferredEditorModality.value = preferredNewModality.value
  mgr.startNewConnection(familyId, { preferredModality: preferredNewModality.value })
  preferredNewModality.value = undefined
  if (isCompact.value) mobileView.value = 'detail'
}

function handleToggleModality(modality: ModelModality, enabled: boolean) {
  const draft = mgr.draft.value
  if (!draft) return
  if (enabled) {
    if (!draft.capabilities[modality]) {
      const created = mgr.buildDefaultCapability(draft.familyId, draft.region, modality)
      if (created) {
        ;(draft.capabilities as Record<string, ModalityCapability | undefined>)[modality] = created
      }
    } else {
      draft.capabilities[modality]!.enabled = true
    }
  } else if (draft.capabilities[modality]) {
    draft.capabilities[modality]!.enabled = false
  }
}

function handleUpdateCapability(modality: ModelModality, next: ModalityCapability) {
  const draft = mgr.draft.value
  if (!draft) return
  ;(draft.capabilities as Record<string, ModalityCapability | undefined>)[modality] = next
}

function handleAddModel(modality: ModelModality, modelId: string) {
  const draft = mgr.draft.value
  if (!draft) return
  let cap = draft.capabilities[modality]
  if (!cap) {
    cap = mgr.buildDefaultCapability(draft.familyId, draft.region, modality)
    if (!cap) return
    ;(draft.capabilities as Record<string, ModalityCapability | undefined>)[modality] = cap
  }
  if (cap.models.some((m) => m.modelId === modelId)) return
  cap.models.push({
    legacyConfigId: mgr.generateLegacyId(modality, cap.adapterId),
    modelId,
    enabled: true,
  })
  if (!cap.defaultModelId) {
    cap.defaultModelId = modelId
  }
}

function handleAddModels(modality: ModelModality, modelIds: string[]) {
  let added = 0
  for (const id of modelIds) {
    const capBefore = mgr.draft.value?.capabilities[modality]?.models.length ?? 0
    handleAddModel(modality, id)
    const capAfter = mgr.draft.value?.capabilities[modality]?.models.length ?? 0
    if (capAfter > capBefore) added += 1
  }
  if (added > 1) {
    toast.success(t('modelManager.providerModels.batchModelsAdded', { count: added }))
  }
}

async function handleProbeConnection() {
  if (!(await confirmCorsIfNeeded())) return
  try {
    await mgr.probeDraftConnection()
  } catch (error) {
    toast.error(getI18nErrorMessage(error, t('common.error')))
  }
}

async function handleDetectProtocol(probeModelId?: string) {
  try {
    const res = await mgr.detectDraftProtocol(probeModelId)
    if (res?.ok && res.urlChanged) {
      toast.success(t('modelManager.providerModels.detectToastFixedUrl'))
    }
  } catch (error) {
    toast.error(getI18nErrorMessage(error, t('common.error')))
  }
}

async function handleProbeModel(modality: ModelModality, entry: EnabledModelEntry) {
  if (!(await confirmCorsIfNeeded(modality))) return
  try {
    await mgr.probeDraftModel(modality, entry)
  } catch (error) {
    toast.error(getI18nErrorMessage(error, t('common.error')))
  }
}

async function handleProbeAllModels(modality: ModelModality) {
  if (!(await confirmCorsIfNeeded(modality))) return
  try {
    const summary = await mgr.probeAllDraftModels(modality)
    if (summary.total > 0) {
      toast.info(
        t('modelManager.providerModels.batchTestSummary', {
          passed: summary.passed,
          total: summary.total,
        }),
      )
    }
  } catch (error) {
    toast.error(getI18nErrorMessage(error, t('common.error')))
  }
}

async function handleFetchModels(modality: ModelModality) {
  try {
    const list = await mgr.fetchDynamicModels(modality)
    toast.success(t('modelManager.fetchModelsSuccess', { count: list.length }))
  } catch (error) {
    toast.error(t('modelManager.fetchModelsFailed', { error: getI18nErrorMessage(error, t('common.error')) }))
  }
}

async function handleSave() {
  try {
    const saved = await mgr.saveDraft()
    if (saved) {
      toast.success(t('modelManager.providerModels.saveSuccess'))
      emit('modelsUpdated', saved.id)
    }
  } catch (error) {
    toast.error(getI18nErrorMessage(error, t('common.error')))
  }
}

async function handleClone() {
  try {
    const cloned = await mgr.cloneSelected()
    if (cloned) {
      toast.success(t('modelManager.providerModels.cloneSuccess'))
      emit('modelsUpdated', cloned.id)
    }
  } catch (error) {
    toast.error(getI18nErrorMessage(error, t('modelManager.cloneFailed')))
  }
}

function confirmDelete() {
  if (!dialog) {
    void handleDelete()
    return
  }
  dialog.warning({
    title: t('modelManager.deleteModel'),
    content: t('modelManager.deleteConfirm'),
    positiveText: t('common.delete'),
    negativeText: t('common.cancel'),
    onPositiveClick: () => {
      void handleDelete()
    },
  })
}

async function handleDelete() {
  try {
    const ok = await mgr.deleteSelected()
    if (ok) {
      toast.success(t('modelManager.providerModels.deleteSuccess'))
      if (isCompact.value) mobileView.value = 'list'
      emit('modelsUpdated')
    }
  } catch (error) {
    toast.error(getI18nErrorMessage(error, t('common.error')))
  }
}

async function handleSubscriptionUpdated() {
  await mgr.loadConnections()
  notifyAllModelWorkspacesUpdated()
  emit('modelsUpdated')
}

async function openByLegacyId(modality: ModelModality, legacyConfigId: string) {
  preferredEditorModality.value = modality
  const found = await mgr.selectByLegacyId(modality, legacyConfigId)
  if (found && isCompact.value) {
    mobileView.value = 'detail'
  }
}

function openAdd(modality?: ModelModality) {
  preferredNewModality.value = modality
  showPicker.value = true
  void mgr.scanLocalServices()
}

function openSubscription() {
  subscriptionRef.value?.open()
}

defineExpose({
  openByLegacyId,
  openAdd,
  openSubscription,
  confirmDiscardIfDirty,
  refresh: () => mgr.loadConnections(),
})
</script>

<style scoped>
.provider-workbench {
  display: grid;
  grid-template-columns: 268px minmax(0, 1fr);
  height: 100%;
  min-height: 0;
  overflow: hidden;
  background: var(--ui-surface);
}
.provider-workbench--compact {
  grid-template-columns: minmax(0, 1fr);
}
.workbench-left,
.workbench-right {
  min-height: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
}
.workbench-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--ui-text-3);
  font-size: 13px;
  padding: 24px;
  text-align: center;
}
</style>
