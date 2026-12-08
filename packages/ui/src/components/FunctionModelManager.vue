<template>
  <div class="function-model-manager" :class="{ 'function-model-manager--compact': isCompact }">
    <p class="section-hint">{{ t('functionModel.introHint') }}</p>
    <section v-for="role in roles" :key="role.key" class="function-config-card">
      <div class="config-copy">
        <div class="config-heading">
          <h3>{{ t('functionModel.' + role.key) }}</h3>
          <NTag v-if="!isCompact" size="small" :bordered="false">
            {{ t('modelManager.textModels') }}
          </NTag>
        </div>
        <p class="section-hint">{{ t('functionModel.' + role.key + 'Hint') }}</p>
        <p v-if="!role.available" class="section-hint section-warning">
          {{ t('functionModel.' + role.key + 'Unavailable') }}
        </p>
      </div>
      <div class="model-select-row">
        <TextModelSelector
          :data-testid="'function-' + role.key"
          :model-value="role.model"
          :options="modelOptions"
          :placeholder="role.key === 'evaluationModel' ? t('functionModel.evaluationModelPlaceholder') : t('model.select.placeholder')"
          size="medium"
          :clearable="role.key === 'evaluationModel'"
          :clear-label="t('model.selector.followDefault')"
          @focus="refreshModels"
          @config="handleOpenModelManager"
          @update:model-value="value => saveSelection(role.save, value)"
        />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTag } from 'naive-ui'
import TextModelSelector from './TextModelSelector.vue'
import { useFunctionModelManager } from '../composables/model/useFunctionModelManager'
import { DataTransformer } from '../utils/data-transformer'
import { getProviderDisplayName, getTextModelConfigDisplayName } from '../utils/provider-display'
import type { AppServices } from '../types/services'
import type { ModelSelectOption } from '../types/select-options'
import { useWorkspaceLayout } from '../composables/ui/useWorkspaceLayout'
import { useToast } from '../composables/ui/useToast'
import { formatErrorSummary } from '../utils/error'

const { t } = useI18n()
const { isCompact } = useWorkspaceLayout()
const toast = useToast()

// 获取服务
const services = inject<AppServices | Ref<AppServices | null>>('services')
if (!services) {
  throw new Error('[FunctionModelManager] services not provided')
}

// 注入 App 层统一的 openModelManager 接口（如果存在）
const appOpenModelManager = inject<
  ((tab?: 'text' | 'image' | 'function') => void) | null
>('openModelManager', null)

// 统一转为 Ref 格式
const servicesRef: Ref<AppServices | null> = 'value' in services
  ? (services as Ref<AppServices | null>)
  : ref(services as AppServices)

// 使用功能模型管理器（单例）
const functionModelManager = useFunctionModelManager(servicesRef)
const roles = computed(() => [
  { key: 'evaluationModel', model: functionModelManager.evaluationModel.value,
    available: functionModelManager.isEvaluationModelAvailable.value, save: functionModelManager.setEvaluationModel },
  { key: 'imageRecognitionModel', model: functionModelManager.imageRecognitionModel.value,
    available: functionModelManager.isImageRecognitionModelAvailable.value, save: functionModelManager.setImageRecognitionModel },
  { key: 'videoUnderstandingModel', model: functionModelManager.videoUnderstandingModel.value,
    available: functionModelManager.isVideoUnderstandingModelAvailable.value, save: functionModelManager.setVideoUnderstandingModel },
])

// 模型选项列表
const modelOptions = ref<ModelSelectOption[]>([])

const ensureInitializedIfSupported = async (manager: unknown) => {
  if (!manager || typeof manager !== 'object') return
  const m = manager as { ensureInitialized?: () => Promise<void> }
  if (typeof m.ensureInitialized === 'function') {
    await m.ensureInitialized()
  }
}

// 刷新模型列表
let modelListRefreshToken = 0
const refreshModels = async () => {
  const token = ++modelListRefreshToken
  if (!servicesRef.value?.modelManager) {
    modelOptions.value = []
    return
  }

  try {
    const manager = servicesRef.value.modelManager
    await ensureInitializedIfSupported(manager)
    const enabledModels = await manager.getEnabledModels()
    if (token !== modelListRefreshToken) return

    const getProviderName = (model: ModelSelectOption['raw']) => getProviderDisplayName(model.providerMeta, t)
    const getModelName = (model: ModelSelectOption['raw']) => getTextModelConfigDisplayName(model, t)
    modelOptions.value = DataTransformer.modelsToSelectOptions(enabledModels, { getProviderName, getModelName })
  } catch (error) {
    if (token !== modelListRefreshToken) return
    console.error('[FunctionModelManager] Failed to refresh models:', error)
    toast.error(formatErrorSummary(t('functionModel.loadFailed'), error))
  }
}

const normalizeModelValue = (
  newValue: string | number | (string | number)[] | null
) => {
  return typeof newValue === 'string'
    ? newValue
    : Array.isArray(newValue)
      ? String(newValue[0] ?? '')
      : newValue === null
        ? ''
        : String(newValue)
}

const saveSelection = async (
  save: (key: string) => Promise<void>,
  newValue: string | number | (string | number)[] | null
) => {
  try {
    await save(normalizeModelValue(newValue))
  } catch (error) {
    toast.error(formatErrorSummary(t('functionModel.saveFailed'), error))
  }
}

// 初始化
const initialize = async () => {
  try {
    await refreshModels()
    await functionModelManager.initialize()
  } catch (error) {
    toast.error(formatErrorSummary(t('functionModel.loadFailed'), error))
  }
}

// 打开模型管理器
const handleOpenModelManager = () => {
  // Configuration actions open connection settings; function selection remains global.
  if (appOpenModelManager) {
    appOpenModelManager('text')
    return
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('model-manager:set-tab', { detail: 'text' }))
  }
  console.warn('[FunctionModelManager] openModelManager not provided by host app')
}

// 刷新
const refresh = async () => {
  try {
    await refreshModels()
    await functionModelManager.refresh()
  } catch (error) {
    toast.error(formatErrorSummary(t('functionModel.loadFailed'), error))
  }
}

onMounted(initialize)

defineExpose({ refresh })
</script>

<style scoped>
.function-model-manager {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--ui-space-3);
  container-type: inline-size;
}

.function-config-card {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  align-items: center;
  gap: var(--ui-space-3);
  padding: var(--ui-space-3);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-md);
  background: var(--ui-surface);
}

.config-copy {
  display: grid;
  gap: var(--ui-space-1);
  min-width: 0;
  overflow-wrap: anywhere;
}

.config-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ui-space-2);
}

.config-heading h3 {
  margin: 0;
  color: var(--ui-text-1);
  font-size: var(--ui-text-base);
  font-weight: 600;
  line-height: 1.45;
}

.section-hint {
  margin: 0;
  color: var(--ui-text-2);
  font-size: var(--ui-text-sm);
  line-height: 1.5;
}

.section-warning {
  color: var(--ui-warning);
}

.model-select-row {
  min-width: 0;
}

@container (min-width: 36rem) {
  .function-model-manager:not(.function-model-manager--compact) .function-config-card {
    grid-template-columns: minmax(0, 1fr) minmax(0, 42%);
    gap: var(--ui-space-4);
    padding: var(--ui-space-4);
  }
}
</style>
