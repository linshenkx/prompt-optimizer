<template>
  <NCard size="small" class="modality-card" :data-testid="`modality-card-${modality}`">
    <template #header>
      <div class="modality-header">
        <div class="modality-header-left">
          <component :is="modalityIcon" :size="16" />
          <span class="modality-title">{{ modalityTitle }}</span>
          <NTag v-if="capability && enabledModelCount > 0" size="tiny" round :bordered="false">
            {{ enabledModelCount }}
          </NTag>
        </div>
        <div class="modality-header-right">
          <NButton
            v-if="capability && !(modality === 'video' && isExtension)"
            size="tiny"
            secondary
            :loading="probing"
            :data-testid="`test-modality-${modality}`"
            @click="emit('probe', modality)"
          >
            {{ t('modelManager.providerModels.testModality') }}
          </NButton>
          <NSwitch
            v-if="!(modality === 'video' && isExtension)"
            size="small"
            :value="Boolean(capability?.enabled)"
            :data-testid="`toggle-modality-${modality}`"
            @update:value="handleToggleModality"
          />
        </div>
      </div>
    </template>

    <NAlert v-if="modality === 'video' && isExtension" type="info" :show-icon="true" size="small">
      {{ t('modelManager.providerModels.extensionVideoReadonly') }}
    </NAlert>

    <div v-else-if="capability" class="modality-body">
      <div v-if="effectiveEndpoint.baseURL" class="effective-endpoint-line">
        {{ t('modelManager.providerModels.effectiveEndpoint', { url: effectiveEndpoint.baseURL }) }}
      </div>

      <NAlert
        v-if="probeResult"
        :type="probeResult.ok ? 'success' : 'error'"
        size="small"
        closable
      >
        <template v-if="probeResult.ok">
          {{ t('modelManager.providerModels.probeSuccess', { ms: probeResult.latencyMs }) }}
        </template>
        <template v-else>
          {{ t('modelManager.providerModels.probeFailed', { error: probeResult.error || probeResult.errorCode || 'Unknown error' }) }}
        </template>
      </NAlert>

      <div class="modality-models-section">
        <div class="modality-models-header">
          <span class="modality-sub-label">{{ t('modelManager.providerModels.modelsHeading') }}</span>
          <NButton
            v-if="canFetchDynamic"
            size="tiny"
            quaternary
            :loading="fetching"
            @click="emit('fetchModels', modality)"
          >
            <template #icon><RefreshCw :size="12" /></template>
            {{ t('modelManager.providerModels.fetchModels') }}
          </NButton>
        </div>

        <div v-if="capability.models.length > 0" class="model-entry-list">
          <div
            v-for="(entry, idx) in capability.models"
            :key="entry.legacyConfigId"
            class="model-entry-row"
          >
            <div class="model-entry-main">
              <div class="model-entry-top">
                <NSwitch
                  size="small"
                  :value="entry.enabled"
                  @update:value="(val) => updateEntry(idx, { enabled: val })"
                />
                <span class="model-entry-id">{{ entry.modelId }}</span>
                <NTag
                  v-if="capability.defaultModelId === entry.modelId"
                  size="tiny"
                  type="primary"
                  :bordered="false"
                >
                  {{ t('modelManager.providerModels.defaultTag') }}
                </NTag>
              </div>
              <div v-if="modality === 'video'" class="model-entry-video-extra">
                <NInput
                  size="tiny"
                  :value="entry.customModel || ''"
                  :placeholder="t('modelManager.providerModels.customWireModelPlaceholder')"
                  @update:value="(val) => updateEntry(idx, { customModel: val.trim() || undefined })"
                />
              </div>
            </div>
            <div class="model-entry-actions">
              <NButton
                v-if="capability.defaultModelId !== entry.modelId"
                size="tiny"
                quaternary
                @click="setDefaultModel(entry.modelId)"
              >
                {{ t('modelManager.providerModels.setDefault') }}
              </NButton>
              <NButton
                size="tiny"
                quaternary
                :loading="probing"
                @click="emit('probe', modality, entry.modelId)"
              >
                {{ t('modelManager.providerModels.testModality') }}
              </NButton>
              <NButton
                v-if="!isSubscription"
                size="tiny"
                quaternary
                type="error"
                @click="removeEntry(idx)"
              >
                <template #icon><Trash2 :size="12" /></template>
              </NButton>
            </div>
          </div>
        </div>

        <div v-if="!isSubscription" class="add-model-row">
          <NSelect
            v-if="combinedModelOptions.length > 0"
            v-model:value="newModelInput"
            size="small"
            filterable
            tag
            clearable
            :options="combinedModelOptions"
            :placeholder="t('modelManager.providerModels.addModelPlaceholder')"
          />
          <NInput
            v-else
            v-model:value="newModelInput"
            size="small"
            :placeholder="t('modelManager.providerModels.addModelPlaceholder')"
            @keyup.enter="handleAddModel"
          />
          <NButton size="small" secondary type="primary" :disabled="!newModelInput?.trim()" @click="handleAddModel">
            <template #icon><Plus :size="14" /></template>
            {{ t('modelManager.providerModels.addModelButton') }}
          </NButton>
        </div>
      </div>

      <NCollapse v-if="!isSubscription && connection.authKind !== 'browser-builtin'" class="override-collapse">
        <NCollapseItem :title="t('modelManager.providerModels.modalityOverride')" name="override">
          <div class="override-fields">
            <NInput
              size="small"
              :value="capability.override?.baseURL || ''"
              :placeholder="t('modelManager.providerModels.overrideBaseUrlPlaceholder')"
              @update:value="(val) => updateOverride('baseURL', val)"
            />
            <NInput
              size="small"
              type="password"
              show-password-on="click"
              :value="capability.override?.apiKey || ''"
              :placeholder="t('modelManager.providerModels.overrideApiKeyPlaceholder')"
              @update:value="(val) => updateOverride('apiKey', val)"
            />
            <NSelect
              v-if="modality === 'text' && spec.supportsRequestStyle"
              size="small"
              clearable
              :value="capability.override?.requestStyle || capability.meta?.requestStyle || null"
              :options="requestStyleOptions"
              :placeholder="t('modelManager.providerModels.requestStyleLabel')"
              @update:value="(val) => updateOverride('requestStyle', val || undefined)"
            />
          </div>
        </NCollapseItem>
      </NCollapse>
    </div>
  </NCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Film, Image as ImageIcon, MessageSquare, Plus, RefreshCw, Trash2 } from '@lucide/vue'
import { NAlert, NButton, NCard, NCollapse, NCollapseItem, NInput, NSelect, NSwitch, NTag, type SelectOption } from 'naive-ui'
import {
  getProviderFamilySpec,
  resolveEffectiveEndpoint,
  type EnabledModelEntry,
  type ModalityCapability,
  type ModalityProbeStatus,
  type ModelModality,
  type ProviderConnection,
  type RequestStyle,
} from '@prompt-optimizer/core'
import type { ModelOptionItem } from './useProviderConnectionManager'

const props = defineProps<{
  connection: ProviderConnection
  modality: ModelModality
  capability: ModalityCapability | undefined
  staticOptions: ModelOptionItem[]
  dynamicOptions: ModelOptionItem[]
  fetching: boolean
  probing: boolean
  probeResult?: ModalityProbeStatus
  isExtension: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle', modality: ModelModality, enabled: boolean): void
  (e: 'updateCapability', modality: ModelModality, next: ModalityCapability): void
  (e: 'addModel', modality: ModelModality, modelId: string): void
  (e: 'fetchModels', modality: ModelModality): void
  (e: 'probe', modality: ModelModality, modelId?: string): void
}>()

const { t } = useI18n()
const newModelInput = ref<string | null>(null)

const spec = computed(() => getProviderFamilySpec(props.connection.familyId))
const isSubscription = computed(() => props.connection.authKind === 'oauth-subscription')

const modalityTitle = computed(() => {
  if (props.modality === 'text') return t('modelManager.providerModels.modalityText')
  if (props.modality === 'image') return t('modelManager.providerModels.modalityImage')
  return t('modelManager.providerModels.modalityVideo')
})

const modalityIcon = computed(() => {
  if (props.modality === 'text') return MessageSquare
  if (props.modality === 'image') return ImageIcon
  return Film
})

const enabledModelCount = computed(() =>
  (props.capability?.models ?? []).filter((m) => m.enabled).length,
)

const effectiveEndpoint = computed(() => resolveEffectiveEndpoint(props.connection, props.modality))

const canFetchDynamic = computed(() =>
  !isSubscription.value && Boolean(spec.value.supportsDynamicModels?.[props.modality]),
)

const combinedModelOptions = computed<SelectOption[]>(() => {
  const seen = new Set<string>()
  const merged: SelectOption[] = []
  for (const item of [...props.dynamicOptions, ...props.staticOptions]) {
    if (!seen.has(item.value)) {
      seen.add(item.value)
      merged.push({ label: item.label, value: item.value })
    }
  }
  return merged
})

const requestStyleOptions = [
  { label: 'Chat Completions (/chat/completions)', value: 'chat_completions' },
  { label: 'Responses API (/responses)', value: 'responses' },
]

function handleToggleModality(enabled: boolean) {
  emit('toggle', props.modality, enabled)
}

function updateEntry(index: number, patch: Partial<EnabledModelEntry>) {
  if (!props.capability) return
  const models = props.capability.models.map((item, idx) =>
    idx === index ? { ...item, ...patch } : item,
  )
  emit('updateCapability', props.modality, { ...props.capability, models })
}

function removeEntry(index: number) {
  if (!props.capability) return
  const removed = props.capability.models[index]
  const models = props.capability.models.filter((_, idx) => idx !== index)
  const defaultModelId =
    props.capability.defaultModelId === removed?.modelId
      ? models[0]?.modelId
      : props.capability.defaultModelId
  emit('updateCapability', props.modality, { ...props.capability, models, defaultModelId })
}

function setDefaultModel(modelId: string) {
  if (!props.capability) return
  emit('updateCapability', props.modality, { ...props.capability, defaultModelId: modelId })
}

function handleAddModel() {
  const val = newModelInput.value?.trim()
  if (!val) return
  emit('addModel', props.modality, val)
  newModelInput.value = null
}

function updateOverride(field: 'baseURL' | 'apiKey' | 'requestStyle', value: string | undefined) {
  if (!props.capability) return
  const nextOverride = { ...(props.capability.override ?? {}) }
  const cleaned = typeof value === 'string' ? value.trim() : value
  if (!cleaned) {
    delete nextOverride[field]
  } else if (field === 'requestStyle') {
    nextOverride.requestStyle = cleaned as RequestStyle
  } else {
    nextOverride[field] = cleaned
  }
  emit('updateCapability', props.modality, {
    ...props.capability,
    override: Object.keys(nextOverride).length > 0 ? nextOverride : undefined,
  })
}
</script>

<style scoped>
.modality-card {
  border-radius: var(--ui-radius-md);
}
.modality-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.modality-header-left,
.modality-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
.modality-title {
  font-size: 13px;
  font-weight: 600;
}
.modality-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.effective-endpoint-line {
  font-size: 11px;
  color: var(--ui-text-muted);
  word-break: break-all;
}
.modality-models-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.modality-models-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.modality-sub-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--ui-text-secondary, var(--ui-text));
}
.model-entry-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.model-entry-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-radius: var(--ui-radius-sm);
  border: 1px solid var(--ui-border);
  background: var(--ui-surface-subtle);
}
.model-entry-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.model-entry-top {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.model-entry-id {
  font-size: 12px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.model-entry-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}
.add-model-row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.override-collapse {
  margin-top: 2px;
}
.override-fields {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
</style>
