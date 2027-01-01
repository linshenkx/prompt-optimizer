<template>
  <section class="modality-section" :data-testid="`modality-card-${modality}`">
    <div class="modality-bar">
      <div class="modality-bar-left">
        <slot v-if="$slots.tabs" name="tabs" />
        <template v-else>
          <component :is="modalityIcon" :size="15" class="modality-bar-icon" />
          <span class="modality-bar-title">{{ modalityTitle }}</span>
          <span v-if="capability" class="modality-count-pill">
            {{ enabledModelCount }}/{{ capability.models.length }}
          </span>
        </template>
        <NTag
          v-if="modality === 'video' && capability && !(modality === 'video' && isExtension)"
          size="tiny"
          :type="videoKeySource === 'none' ? 'warning' : 'default'"
          :bordered="false"
        >
          {{ t(`video.keySource.${videoKeySource}`) }}
        </NTag>
      </div>

      <div class="modality-bar-right">
        <NButton
          v-if="capability && canFetchDynamic"
          size="tiny"
          quaternary
          :loading="fetching"
          :data-testid="`fetch-models-${modality}`"
          @click="emit('fetchModels', modality)"
        >
          <template #icon><RefreshCw :size="12" /></template>
          {{ t('modelManager.providerModels.fetchModels') }}
          <span v-if="dynamicOptions.length > 0" class="fetched-count-badge">({{ dynamicOptions.length }})</span>
        </NButton>

        <NButton
          v-if="capability && enabledModelCount >= 2 && !(modality === 'video' && isExtension)"
          size="tiny"
          quaternary
          :disabled="probeDisabled || batchProbing"
          :data-testid="`probe-all-${modality}`"
          @click="emit('probeAllModels', modality)"
        >
          <template #icon><ListChecks :size="12" /></template>
          {{ t('modelManager.providerModels.testAllModelsAction') }}
        </NButton>

        <NSwitch
          v-if="!(modality === 'video' && isExtension)"
          size="small"
          :value="Boolean(capability?.enabled)"
          :data-testid="`toggle-modality-${modality}`"
          @update:value="(val) => emit('toggle', modality, val)"
        />
      </div>
    </div>

    <NAlert v-if="modality === 'video' && isExtension" type="info" :show-icon="true" class="modality-alert">
      {{ t('modelManager.providerModels.extensionVideoReadonly') }}
    </NAlert>

    <div v-else-if="capability" class="modality-content">
      <div v-if="shouldShowEffectiveEndpoint" class="endpoint-readout">
        <span class="endpoint-readout-label">{{ t('modelManager.providerModels.effectiveEndpointShort') }}</span>
        <code class="endpoint-readout-url">{{ effectiveEndpoint.baseURL }}</code>
      </div>

      <NAlert
        v-if="localApiKeyRequired && modality === 'text'"
        type="warning"
        :show-icon="true"
        class="modality-alert"
      >
        {{ localApiKeyNotice }}
      </NAlert>

      <div v-if="capability.models.length > 0" class="model-table">
        <ModalityModelRow
          v-for="(entry, idx) in capability.models"
          :key="entry.legacyConfigId"
          :modality="modality"
          :adapter-id="capability.adapterId"
          :entry="entry"
          :is-default="capability.defaultModelId === entry.modelId"
          :show-default-control="capability.models.length > 1"
          :is-subscription="isSubscription"
          :probing="Boolean(modelProbing[buildModelRowKey(modality, entry)])"
          :probe-disabled="probeDisabled || batchProbing"
          :probe-result="modelProbeResults[buildModelRowKey(modality, entry)]"
          :capability-badges="getCapabilityBadges(modality, capability.adapterId, entry)"
          :parameter-definitions="getParameterDefinitions(modality, capability.adapterId, entry)"
          @update="(patch) => updateEntry(idx, patch)"
          @set-default="setDefaultModel(entry.modelId)"
          @remove="removeEntry(idx)"
          @probe="emit('probeModel', modality, entry)"
        />
      </div>
      <div v-else class="model-table-empty">
        {{ t('modelManager.providerModels.noModelsInModality') }}
      </div>

      <div v-if="!isSubscription" class="add-model-bar">
        <NSelect
          v-if="combinedModelOptions.length > 0"
          ref="addModelSelectRef"
          v-model:value="newModelInput"
          size="small"
          filterable
          tag
          clearable
          consistent-menu-width
          class="add-model-input"
          :options="combinedModelOptions"
          :filter="filterModelOption"
          :placeholder="t('modelManager.providerModels.addModelPlaceholder')"
          @search="(q) => { pendingModelSearch = q }"
          @update:value="() => { pendingModelSearch = '' }"
        />
        <NInput
          v-else
          v-model:value="newModelInput"
          size="small"
          class="add-model-input"
          :placeholder="t('modelManager.providerModels.addModelPlaceholder')"
          @keyup.enter="handleAddModel"
        />
        <NButton
          size="small"
          secondary
          :disabled="!(newModelInput?.trim() || pendingModelSearch.trim())"
          :data-testid="`add-model-btn-${modality}`"
          @click="handleAddModel"
        >
          <template #icon><Plus :size="14" /></template>
          {{ t('modelManager.providerModels.addModelButton') }}
        </NButton>
      </div>

      <div v-if="canShowPerModalityOverride" class="override-disclosure">
        <button
          type="button"
          class="override-disclosure-trigger"
          :data-testid="`toggle-override-${modality}`"
          @click="showOverride = !showOverride"
        >
          <ChevronDown
            :size="13"
            class="override-disclosure-chevron"
            :class="{ 'override-disclosure-chevron--open': showOverride || hasActiveOverride }"
          />
          <span>{{ t('modelManager.providerModels.modalityCustomEndpointToggle') }}</span>
          <span v-if="hasActiveOverride" class="override-active-dot" aria-hidden="true" />
        </button>

        <div
          v-if="showOverride || hasActiveOverride"
          class="override-panel"
          :data-testid="`override-panel-${modality}`"
        >
          <div class="override-panel-grid">
            <div class="override-field">
              <label class="override-field-label">{{ t('modelManager.providerModels.overrideBaseUrlLabel') }}</label>
              <NInput
                size="small"
                :value="capability.override?.baseURL || ''"
                :placeholder="t('modelManager.providerModels.overrideBaseUrlPlaceholder')"
                @update:value="(val) => updateOverride('baseURL', val)"
              />
            </div>
            <div class="override-field">
              <label class="override-field-label">{{ t('modelManager.providerModels.overrideApiKeyLabel') }}</label>
              <NInput
                size="small"
                type="password"
                show-password-on="click"
                :value="capability.override?.apiKey || ''"
                :placeholder="t('modelManager.providerModels.overrideApiKeyPlaceholder')"
                @update:value="(val) => updateOverride('apiKey', val)"
              />
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-else class="modality-disabled-state">
      <span>{{ t('modelManager.providerModels.modalityNotEnabled') }}</span>
      <NButton size="tiny" secondary @click="emit('toggle', modality, true)">
        {{ t('modelManager.providerModels.enableModalityAction') }}
      </NButton>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronDown, Film, Image as ImageIcon, ListChecks, MessageSquare, Plus, RefreshCw } from '@lucide/vue'
import { NAlert, NButton, NInput, NSelect, NSwitch, NTag, type SelectOption } from 'naive-ui'
import {
  getDefaultVideoAdapterRegistry,
  getEnvVar,
  getProviderFamilySpec,
  isOfficialVideoBaseURL,
  resolveEffectiveEndpoint,
  type EnabledModelEntry,
  type ImageParameterDefinition,
  type ModalityCapability,
  type ModelModality,
  type ParameterDefinition,
  type ProviderConnection,
  type VideoProviderId,
} from '@prompt-optimizer/core'
import ModalityModelRow, { type ModelCapabilityBadge, type ModelRowProbeResult } from './ModalityModelRow.vue'
import { buildModelRowKey, type ModelOptionItem } from './useConnectionRuntimeState'

const props = defineProps<{
  connection: ProviderConnection
  modality: ModelModality
  capability: ModalityCapability | undefined
  staticOptions: ModelOptionItem[]
  dynamicOptions: ModelOptionItem[]
  fetching: boolean
  batchProbing: boolean
  localApiKeyRequired: boolean
  modelProbing: Record<string, boolean>
  modelProbeResults: Record<string, ModelRowProbeResult>
  probeDisabled?: boolean
  getParameterDefinitions: (
    modality: ModelModality,
    adapterId: string,
    entry: EnabledModelEntry,
  ) => readonly (ParameterDefinition | ImageParameterDefinition)[]
  getCapabilityBadges: (
    modality: ModelModality,
    adapterId: string,
    entry: EnabledModelEntry,
  ) => ModelCapabilityBadge[]
  isMultiModal?: boolean
  isExtension: boolean
}>()

const emit = defineEmits<{
  (e: 'toggle', modality: ModelModality, enabled: boolean): void
  (e: 'updateCapability', modality: ModelModality, next: ModalityCapability): void
  (e: 'addModel', modality: ModelModality, modelId: string): void
  (e: 'addModels', modality: ModelModality, modelIds: string[]): void
  (e: 'fetchModels', modality: ModelModality): void
  (e: 'probeModel', modality: ModelModality, entry: EnabledModelEntry): void
  (e: 'probeAllModels', modality: ModelModality): void
}>()

const { t } = useI18n()
const newModelInput = ref<string | null>(null)
const pendingModelSearch = ref('')
const addModelSelectRef = ref<{ blur?: () => void } | null>(null)
const showOverride = ref(false)

watch(
  () => `${props.connection.id}:${props.modality}`,
  () => {
    showOverride.value = false
    newModelInput.value = null
    pendingModelSearch.value = ''
  },
)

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

const hasActiveOverride = computed(() => {
  const ov = props.capability?.override
  return Boolean(ov && (ov.baseURL || ov.apiKey))
})

const canShowPerModalityOverride = computed(() => {
  if (isSubscription.value || props.connection.authKind === 'browser-builtin') return false
  if (props.modality === 'video' && props.isExtension) return false
  return Boolean(props.isMultiModal || hasActiveOverride.value)
})

const shouldShowEffectiveEndpoint = computed(() => {
  const url = effectiveEndpoint.value.baseURL?.trim()
  if (!url) return false
  if (showOverride.value || hasActiveOverride.value) return true
  const regionUrls = spec.value.defaultBaseURLs[props.connection.region] ?? spec.value.defaultBaseURLs.default
  const displayedConnectionUrl = (
    props.connection.baseURL?.trim()
    || regionUrls?.text
    || regionUrls?.image
    || regionUrls?.video
    || ''
  ).replace(/\/+$/, '')
  return url.replace(/\/+$/, '') !== displayedConnectionUrl
})

const videoKeySource = computed<'saved' | 'environment' | 'none'>(() => {
  if (props.modality !== 'video' || !props.capability) return 'none'
  if (effectiveEndpoint.value.apiKey?.trim()) return 'saved'
  const adapterId = props.capability.adapterId as VideoProviderId
  const provider = getDefaultVideoAdapterRegistry().getProvider(adapterId)
  if (provider && isOfficialVideoBaseURL(adapterId, effectiveEndpoint.value.baseURL)) {
    const hasEnv = provider.envKeys.some((key) => Boolean(getEnvVar(key)))
    if (hasEnv) return 'environment'
  }
  return 'none'
})

const localApiKeyNotice = computed(() => {
  const kind = props.capability?.meta?.localServiceKind
  if (props.connection.familyId === 'magpie' || kind === 'magpie') {
    return t('localDiscovery.magpieApiKeyHint')
  }
  if (kind === 'cliproxyapi') {
    return t('localDiscovery.cliproxyapiApiKeyHint')
  }
  return t('localDiscovery.apiKeyHint', { name: props.connection.name || spec.value.name })
})

const canFetchDynamic = computed(() =>
  !isSubscription.value && Boolean(spec.value.supportsDynamicModels?.[props.modality]),
)

const combinedModelOptions = computed<SelectOption[]>(() => {
  const existing = new Set((props.capability?.models ?? []).map((m) => m.modelId))
  const seen = new Set<string>()
  const merged: SelectOption[] = []
  for (const item of [...props.dynamicOptions, ...props.staticOptions]) {
    const value = item.value?.trim()
    if (!value || seen.has(value) || existing.has(value)) continue
    seen.add(value)
    const rawLabel = item.label?.trim()
    const label = rawLabel && rawLabel !== value ? `${value} (${rawLabel})` : value
    merged.push({ label, value })
  }
  return merged
})

function filterModelOption(pattern: string, option: SelectOption): boolean {
  const q = pattern.trim().toLowerCase()
  if (!q) return true
  const val = String(option.value ?? '').toLowerCase()
  const lbl = String(option.label ?? '').toLowerCase()
  return val.includes(q) || lbl.includes(q)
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
  const raw = (newModelInput.value ?? pendingModelSearch.value).trim()
  if (!raw) return
  const parsed = Array.from(
    new Set(
      raw
        .split(/[,，\n]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  )
  if (parsed.length === 1) {
    emit('addModel', props.modality, parsed[0])
  } else if (parsed.length > 1) {
    emit('addModels', props.modality, parsed)
  }
  newModelInput.value = null
  pendingModelSearch.value = ''
  addModelSelectRef.value?.blur?.()
}

function updateOverride(field: 'baseURL' | 'apiKey', value: string | undefined) {
  if (!props.capability) return
  const nextOverride = { ...(props.capability.override ?? {}) }
  const cleaned = typeof value === 'string' ? value.trim() : value
  if (!cleaned) {
    delete nextOverride[field]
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
.modality-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.modality-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.modality-bar-left,
.modality-bar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.modality-bar-icon {
  color: var(--ui-text-2);
}
.modality-bar-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-text-1);
}
.modality-count-pill {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  padding: 1px 6px;
  border-radius: var(--ui-radius-pill);
  background: var(--ui-surface-well);
  color: var(--ui-text-2);
}
.override-active-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--ui-accent);
  margin-left: 4px;
}
.modality-alert {
  border-radius: var(--ui-radius-sm);
}
.modality-content {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.endpoint-readout {
  display: flex;
  align-items: baseline;
  gap: 6px;
  font-size: 11px;
  color: var(--ui-text-3);
  line-height: 1.4;
}
.endpoint-readout-label {
  flex-shrink: 0;
}
.endpoint-readout-url {
  font-family: var(--ui-font-mono);
  color: var(--ui-text-2);
  word-break: break-all;
}
.override-disclosure {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 2px;
}
.override-disclosure-trigger {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border: none;
  background: transparent;
  padding: 2px 0;
  font-size: 12px;
  color: var(--ui-text-3);
  cursor: pointer;
  width: fit-content;
  transition: color 140ms var(--ui-ease);
}
.override-disclosure-trigger:hover {
  color: var(--ui-text-1);
}
.override-disclosure-chevron {
  transition: transform 150ms var(--ui-ease);
  transform: rotate(-90deg);
}
.override-disclosure-chevron--open {
  transform: rotate(0deg);
}
.override-panel {
  padding: 12px;
  border-radius: var(--ui-radius-md);
  border: 1px solid var(--ui-border);
  background: var(--ui-surface-subtle);
}
.override-panel-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
}
.override-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.override-field-label {
  font-size: 11px;
  font-weight: 500;
  color: var(--ui-text-2);
}
.fetched-count-badge {
  margin-left: 3px;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-3);
}
.model-table {
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-md);
  background: var(--ui-surface);
}
.model-table-empty {
  padding: 16px 12px;
  border: 1px dashed var(--ui-border);
  border-radius: var(--ui-radius-md);
  font-size: 12px;
  color: var(--ui-text-3);
  text-align: center;
}
.add-model-bar {
  display: flex;
  gap: 8px;
  align-items: center;
}
.add-model-input {
  flex: 1;
  min-width: 0;
}
.modality-disabled-state {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-radius: var(--ui-radius-md);
  border: 1px dashed var(--ui-border);
  background: var(--ui-surface-subtle);
  font-size: 12px;
  color: var(--ui-text-2);
}
@media (max-width: 640px) {
  .override-panel-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
