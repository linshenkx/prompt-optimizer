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
        :discovered-services="mgr.discoveredServices.value"
        :is-compact="isCompact"
        :is-extension="mgr.isExtension"
        @select="handleSelectConnection"
        @toggle="handleToggleConnection"
        @connect-local="handleConnectLocal"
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
        :modality-probing="mgr.modalityProbing.value"
        :modality-probe-results="mgr.modalityProbeResults.value"
        :fetched-models="mgr.fetchedModels.value"
        :fetching-modality="mgr.fetchingModality.value"
        :get-static-options="mgr.getStaticModelOptions"
        :is-compact="isCompact"
        :is-extension="mgr.isExtension"
        @back="mobileView = 'list'"
        @save="handleSave"
        @discard="mgr.discardDraft()"
        @clone="handleClone"
        @delete="handleDelete"
        @probe-connection="mgr.probeDraftConnection()"
        @probe-modality="(m, id) => mgr.probeDraftModality(m, id)"
        @toggle-modality="handleToggleModality"
        @update-capability="handleUpdateCapability"
        @add-model="handleAddModel"
        @fetch-models="handleFetchModels"
      />
      <div v-else class="workbench-empty">
        <p>{{ t('modelManager.providerModels.selectPrompt') }}</p>
        <NButton type="primary" size="small" @click="showPicker = true">
          {{ t('modelManager.providerModels.addConnection') }}
        </NButton>
      </div>
    </div>

    <AddProviderConnectionPicker
      v-model:show="showPicker"
      :is-extension="mgr.isExtension"
      @pick="handlePickFamily"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import type {
  LocalServiceResult,
  ModalityCapability,
  ModelModality,
  ProviderFamilyId,
} from '@prompt-optimizer/core'
import type { AppServices } from '../../types/services'
import { useWorkspaceLayout } from '../../composables/ui/useWorkspaceLayout'
import { useToast } from '../../composables/ui/useToast'
import ProviderConnectionList from './ProviderConnectionList.vue'
import ProviderConnectionEditor from './ProviderConnectionEditor.vue'
import AddProviderConnectionPicker from './AddProviderConnectionPicker.vue'
import { useProviderConnectionManager } from './useProviderConnectionManager'

const props = defineProps<{
  active: boolean
}>()

const emit = defineEmits<{
  (e: 'modelsUpdated', id?: string): void
}>()

const { t } = useI18n()
const toast = useToast()
const { isCompact } = useWorkspaceLayout()
const services = inject<Ref<AppServices | null>>('services')!
const mgr = useProviderConnectionManager(services)

const showPicker = ref(false)
const mobileView = ref<'list' | 'detail'>('list')
const preferredNewModality = ref<ModelModality | undefined>(undefined)

const isCurrentSaved = computed(() =>
  Boolean(mgr.selectedId.value && mgr.connections.value.some((c) => c.id === mgr.selectedId.value)),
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

function handleSelectConnection(id: string) {
  mgr.selectConnection(id)
  if (isCompact.value) {
    mobileView.value = 'detail'
  }
}

async function handleToggleConnection(id: string, enabled: boolean) {
  try {
    await mgr.toggleConnectionEnabled(id, enabled)
    emit('modelsUpdated', id)
  } catch (error) {
    toast.error(String((error as Error)?.message || error))
  }
}

function handleConnectLocal(service: LocalServiceResult) {
  if (service.baseURL === 'chrome-built-in://local') {
    mgr.startNewConnection('chrome-built-in')
  } else {
    mgr.startFromLocalService(service)
  }
  if (isCompact.value) mobileView.value = 'detail'
}

function handlePickFamily(familyId: ProviderFamilyId) {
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
    displayName: modelId,
    enabled: true,
  })
  if (!cap.defaultModelId) {
    cap.defaultModelId = modelId
  }
}

async function handleFetchModels(modality: ModelModality) {
  try {
    const list = await mgr.fetchDynamicModels(modality)
    toast.success(t('modelManager.fetchModelsSuccess', { count: list.length }))
  } catch (error) {
    toast.error(t('modelManager.fetchModelsFailed', { error: String((error as Error)?.message || error) }))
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
    toast.error(String((error as Error)?.message || error))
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
    toast.error(String((error as Error)?.message || error))
  }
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
    toast.error(String((error as Error)?.message || error))
  }
}

async function openByLegacyId(modality: ModelModality, legacyConfigId: string) {
  const found = await mgr.selectByLegacyId(modality, legacyConfigId)
  if (found && isCompact.value) {
    mobileView.value = 'detail'
  }
}

function openAdd(modality?: ModelModality) {
  preferredNewModality.value = modality
  showPicker.value = true
}

defineExpose({
  openByLegacyId,
  openAdd,
  refresh: () => mgr.loadConnections(),
})
</script>

<style scoped>
.provider-workbench {
  display: grid;
  grid-template-columns: 280px minmax(0, 1fr);
  height: 100%;
  min-height: 0;
  overflow: hidden;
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
  color: var(--ui-text-muted);
  font-size: 13px;
  padding: 24px;
  text-align: center;
}
</style>
