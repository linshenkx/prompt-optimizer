<template>
  <div class="model-selection">
  <ModelSelector v-bind="$attrs" :model-value="modelValue ? normalizedValue : ''" :groups="groups"
    :selected-config="additionalSelection?.group.label || selected?.primary" :selected-label="additionalSelection?.choice.label || selectedModelName"
    :size="size" :disabled="disabled" :placeholder="placeholder" :aria-label="ariaLabel"
    :show-model-types="showModelTypes"
    :clearable="clearable" :clear-label="clearLabel" show-config-action
    :config-action-label="!groups.length ? t('modelManager.addModel') : undefined"
    @update:model-value="choose" @update:show="onShow" @focus="emit('focus')" @config="configure" @retry="retry">
    <template v-if="$slots['selection-detail'] || (parameters && parameterConfig && !additionalSelection)" #selection-detail>
      <slot name="selection-detail">
        <ModelParameterControls v-if="parameterConfig" presentation="summary" mode="text" :model-key="configId + '/' + modelId"
          :provider-id="parameterConfig.providerMeta.id" :definitions="parameterDefinitions" :inherited="inheritedParameters" :model-value="localParameters" />
      </slot>
    </template>
    <template v-if="$slots.parameters || (parameters && parameterConfig && !additionalSelection)" #parameters>
      <slot name="parameters">
        <ModelParameterControls v-if="parameterConfig" mode="text" :model-key="configId + '/' + modelId"
          :provider-id="parameterConfig.providerMeta.id" :definitions="parameterDefinitions" :inherited="inheritedParameters"
          :model-value="localParameters" :disabled="disabled" @update:model-value="updateParameters" />
      </slot>
    </template>
  </ModelSelector>
  <button v-if="subscription && selected?.raw.providerId === CHATGPT_SUBSCRIPTION_PROVIDER" type="button" class="subscription-usage"
    @click="subscription.manageUsage()">{{ t('chatgptSubscription.usingPlan') }} · {{ t('chatgptSubscription.usage') }}</button>
  </div>
</template>
<script setup lang="ts">
import { computed, inject, ref, unref, watch, type MaybeRef, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import ModelSelector from './ModelSelector.vue'
import ModelParameterControls from './ModelParameterControls.vue'
import { CHATGPT_SUBSCRIPTION_PROVIDER, decodeTextModelSelection, encodeTextModelSelection, resolveRuntimeTextModel, resolveTextModelParameterDefinitions } from '@prompt-optimizer/core'
import type { AppServices } from '../types/services'
import type { ModelSelectOption } from '../types/select-options'
import type { ModelSelectorGroup } from '../types/model-selector'
import { findTextModelSelection, getTextModelSelectionConfigId } from '../utils/text-model-selection'
import { getTextModelCatalog, loadTextModelCatalog, mergeModelOptions, rankModelOptions, rememberTextModel } from '../composables/model/textModelCatalog'
import { groupLegacyItemsByConnection, useConnectionGrouping } from '../composables/model/useConnectionGrouping'

defineOptions({ inheritAttrs: false })
const { t } = useI18n()
const subscription = window.electronAPI?.chatgptSubscription
const props = withDefaults(defineProps<{
  modelValue?: string
  options: MaybeRef<ModelSelectOption[]>
  additionalGroups?: ModelSelectorGroup[]
  disabled?: boolean
  size?: 'small' | 'medium' | 'large'
  placeholder?: string
  ariaLabel?: string
  showModelTypes?: boolean
  clearable?: boolean
  clearLabel?: string
  parameters?: boolean
}>(), { modelValue: '', disabled: false, size: 'medium' })
const emit = defineEmits<{ 'update:modelValue': [value: string]; 'update:show': [value: boolean]; focus: []; config: [id?: string] }>()
const services = inject<Ref<AppServices | null>>('services', ref(null))
const addConnection = inject<((tab: 'text') => Promise<void>) | null>('addModelConnection', null)
const openModelManager = inject<((tab: 'text', configId: string) => void | Promise<void>) | null>('openModelManager', null)
const open = ref(false)
const options = computed(() => unref(props.options) || [])
const { resolveMeta } = useConnectionGrouping(services, 'text', () => options.value.map(o => o.value).join(','))
const catalog = computed(() => services.value ? getTextModelCatalog(services.value) : undefined)
const selected = computed(() => findTextModelSelection(options.value, props.modelValue))
const additionalSelection = computed(() => {
  for (const group of props.additionalGroups || []) {
    const choice = group.choices.find(item => item.value === props.modelValue)
    if (choice) return { group, choice }
  }
  return undefined
})
const configId = computed(() => getTextModelSelectionConfigId(props.modelValue))
const modelId = computed(() => decodeTextModelSelection(props.modelValue)?.modelId || selected.value?.raw.modelMeta.id || '')
const localParameters = computed(() => decodeTextModelSelection(props.modelValue)?.paramOverrides || {})
const parameterCache = new Map<string, Record<string, unknown>>()
const parameterConfig = computed(() => {
  const base = options.value.find(option => option.value === configId.value)?.raw
  if (!base) return undefined
  if (base.availableModels) {
    const metadata = base.availableModels.find(model => model.id === modelId.value)
    return metadata ? { ...base, modelId: metadata.id, modelMeta: metadata } : undefined
  }
  try { return services.value?.textAdapterRegistry ? resolveRuntimeTextModel(base, { modelId: modelId.value }, services.value.textAdapterRegistry) : base }
  catch { return base }
})
const parameterDefinitions = computed(() => {
  const config = parameterConfig.value
  if (!config) return []
  if (config.availableModels) return config.modelMeta.parameterDefinitions
  return services.value?.textAdapterRegistry ? resolveTextModelParameterDefinitions({ providerId: config.providerMeta.id,
    modelId: modelId.value, connectionConfig: config.connectionConfig || {}, savedDefinitions: config.modelMeta.parameterDefinitions,
    registry: services.value.textAdapterRegistry }) : config.modelMeta.parameterDefinitions
})
const inheritedParameters = computed(() => ({ ...parameterConfig.value?.modelMeta.defaultParameterValues, ...parameterConfig.value?.paramOverrides }))
function updateParameters(value: Record<string, unknown>) {
  parameterCache.set(selectionKey(configId.value, modelId.value), value)
  emit('update:modelValue', Object.keys(value).length ? encodeTextModelSelection(configId.value, modelId.value, value) : selectionKey(configId.value, modelId.value))
}
const selectedModelName = computed(() => {
  const config = selected.value?.raw
  if (!config) return ''
  if (config.availableModels) return config.availableModels.find(model => model.id === modelId.value)?.name || modelId.value
  const known = catalog.value?.entries[configId.value]?.models.find(model => model.value === modelId.value)?.label
  if (known) return known
  try {
    const name = services.value?.textAdapterRegistry?.getStaticModels(config.providerMeta.id).find(model => model.id === modelId.value)?.name
    if (name) return name
  } catch { /* Custom/removed providers retain their saved display name. */ }
  return config.modelMeta.id === modelId.value ? config.modelMeta.name : modelId.value
})
const connectionBuckets = computed(() => {
  const buckets = groupLegacyItemsByConnection(
    options.value,
    (option) => option.value,
    (option) => option.raw.modelMeta.id,
    resolveMeta,
  )
  const selectedIdx = buckets.findIndex((bucket) => bucket.items.some((option) => option.value === configId.value))
  return selectedIdx > 0
    ? [buckets[selectedIdx], ...buckets.slice(0, selectedIdx), ...buckets.slice(selectedIdx + 1)]
    : buckets
})
const selectionKey = (id: string, model: string) => {
  const config = options.value.find(option => option.value === id)?.raw
  return config && !config.availableModels && config.modelMeta.id === model ? id : encodeTextModelSelection(id, model)
}
const normalizedValue = computed(() => selected.value ? selectionKey(configId.value, modelId.value) : props.modelValue)
const groups = computed(() => [...connectionBuckets.value.map(bucket => {
  const primary = bucket.items[0]
  const activeInBucket = bucket.items.some(option => option.value === configId.value)
  const entry = catalog.value?.entries[primary.value]
  const mountedByModelId = new Map<string, string>()
  const mountedModels: Array<{ value: string; label: string }> = []
  for (const item of bucket.items) {
    if (!mountedByModelId.has(item.raw.modelMeta.id)) {
      mountedByModelId.set(item.raw.modelMeta.id, item.value)
      mountedModels.push({ value: item.raw.modelMeta.id, label: item.raw.modelMeta.name })
    }
  }
  const pinnedModelId = activeInBucket ? modelId.value : (bucket.defaultModelId || primary.raw.modelMeta.id)
  const all = primary.raw.availableModels?.map(model => ({ value: model.id, label: model.name }))
    ?? mergeModelOptions(
      entry?.models || [],
      mountedModels,
      pinnedModelId ? [{ value: pinnedModelId, label: pinnedModelId }] : [],
    )
  const bucketRecent = [
    ...(bucket.defaultModelId && bucket.defaultModelId !== pinnedModelId ? [bucket.defaultModelId] : []),
    ...mountedModels.map(m => m.value).filter(id => id !== pinnedModelId),
    ...bucket.items.flatMap(item => catalog.value?.recent[item.value] || []),
  ]
  return {
    value: primary.value,
    label: primary.primary,
    kind: 'text' as const,
    searchText: primary.secondary,
    configurable: true,
    loading: entry?.loading,
    failed: entry?.failed,
    choices: rankModelOptions(all, pinnedModelId, bucketRecent).map(model => {
      const targetConfigId = mountedByModelId.get(model.value) ?? primary.value
      return {
        value: selectionKey(targetConfigId, model.value),
        label: model.label,
        searchText: model.value,
      }
    }),
  }
}), ...(props.additionalGroups || [])])

async function refresh(force = false) {
  const currentServices = services.value
  if (!currentServices) return
  // Bound concurrent discovery, and share in-flight work between selectors (once per connection).
  const queue = connectionBuckets.value.map(bucket => bucket.items[0])
  await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => {
    while (queue.length) {
      const option = queue.shift()
      if (option) await loadTextModelCatalog(currentServices, option.raw, force)
    }
  }))
}
function onShow(show: boolean) {
  open.value = show
  emit('update:show', show)
  if (show) void refresh()
}
function choose(value: string) {
  parameterCache.set(normalizedValue.value, localParameters.value)
  const cached = parameterCache.get(value)
  const next = decodeTextModelSelection(value)
  const base = options.value.find(option => option.value === value)?.raw
  emit('update:modelValue', cached && Object.keys(cached).length && (next || base)
    ? encodeTextModelSelection(next?.configId || value, next?.modelId || base!.modelMeta.id, cached) : value)
  if (props.additionalGroups?.some(group => group.choices.some(choice => choice.value === value))) return
  if (!value || !services.value) return
  const decoded = decodeTextModelSelection(value)
  const id = decoded?.configId || value
  const model = decoded?.modelId || options.value.find(option => option.value === id)?.raw.modelMeta.id
  if (model) void rememberTextModel(services.value, id, model)
}
async function configure(id?: string) {
  if (id && props.additionalGroups?.some(group => group.value === id)) emit('config', id)
  else if (id && openModelManager) await openModelManager('text', id)
  else if (!groups.value.length && addConnection) await addConnection('text')
  else emit('config')
}
function retry(id: string) {
  const config = options.value.find(option => option.value === id)?.raw
  if (services.value && config) void loadTextModelCatalog(services.value, config, true)
}
watch(options, () => { if (open.value) void refresh() })
defineExpose({ refresh })
</script>
<style scoped>
.model-selection { width: 100%; min-width: 0; }

.subscription-usage {
  margin-top: var(--ui-space-1);
  padding: var(--ui-space-1);
  border: 0;
  border-radius: var(--ui-radius-sm);
  background: none;
  color: var(--ui-text-2);
  font: inherit;
  font-size: var(--ui-text-xs);
  text-align: start;
  cursor: pointer;
}

.subscription-usage:hover {
  color: var(--ui-accent);
  background: var(--ui-surface-hover);
}

.subscription-usage:focus-visible {
  outline: 2px solid var(--ui-accent);
}
</style>
