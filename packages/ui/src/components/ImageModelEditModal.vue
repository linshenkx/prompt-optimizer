<template>
  <AdaptiveModal class="image-model-edit-modal"
    compact-class="image-model-edit-modal--compact"
    :closable="!isCompact"
    :show="show"
    preset="card"
    :title="isCompact ? undefined : (isEditing ? t('modelManager.editModel') : t('modelManager.addImageModel'))"
    size="large"
    :bordered="false"
    :segmented="true"
    @update:show="(value) => !value && close()"
  >
    <template v-if="isCompact" #header>
      <div class="image-model-editor-heading">
        <NButton quaternary circle :aria-label="t('common.close')" :disabled="isSaving" @click="close()">
          <template #icon>
            <UiChevronLeft aria-hidden="true" :size="20" />
          </template>
        </NButton>
        <span>{{ isEditing ? t('modelManager.editModel') : t('modelManager.addImageModel') }}</span>
      </div>
    </template>
    <form class="image-model-editor-form" :class="isCompact ? 'image-model-editor-form--compact' : 'model-form--desktop'" @submit.prevent="save">
        <NForm :label-placement="isCompact ? 'top' : 'left'" :label-width="isCompact ? undefined : 'auto'" :show-feedback="!isCompact" size="small">
          <section class="model-section">
            <h3 v-if="!isCompact" class="ui-panel-title">{{ t('contextEditor.basicInfo') }}</h3>
            <div :class="isCompact ? 'image-model-editor-identity' : 'model-identity-row'">
              <NFormItem label-placement="top" :label="t('image.config.displayName.label')">
                <NInput v-model:value="configForm.name" :placeholder="t('image.config.displayName.placeholder')" required />
              </NFormItem>

              <NFormItem label-placement="top" :label="t('image.config.enabledStatus.label')">
                <NCheckbox v-model:checked="configForm.enabled"></NCheckbox>
              </NFormItem>
            </div>
          </section>
          <NDivider v-if="isCompact" class="model-section-divider" />
          <section class="model-section">
            <h3 v-if="!isCompact" class="ui-panel-title">{{ t('image.provider.section') }}</h3>
            <NFormItem :label="t('image.provider.label')">
              <NSelect
                v-if="isCompact"
                :ref="providerMenu.selectRef"
                v-bind="providerMenu.attrs.value"
                data-testid="image-model-provider-select"
                :value="configForm.providerId"
                :options="mobileProviderOptions"
                :loading="isLoadingProviders"
                :aria-label="t('image.provider.label')"
                filterable
                @update:value="onMobileProviderChange"
                @update:show="providerMenu.onUpdateShow"
              />
              <ProviderPillSelect
                v-else
                v-model:value="configForm.providerId"
                :options="providerOptions"
                :loading="isLoadingProviders"
                :aria-label="t('image.provider.label')"
                :more-label="t('modelManager.provider.more')"
                :label-overrides="providerLabelOverrides"
                @update:value="onProviderChange"
              />
            </NFormItem>


            <NFormItem v-for="field in connectionFields" :key="field.name" :label="t(field.labelKey)">
              <template v-if="field.name === 'apiKey'" #label>
                <NSpace align="center" :size="4">
                  <span>{{ t(field.labelKey) }}</span>
                  <NButton
                    v-if="currentProviderApiKeyUrl"
                    text
                    size="tiny"
                    type="primary"
                    tag="a"
                    :href="currentProviderApiKeyUrl"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="api-key-link"
                    :title="t('modelManager.getApiKey')"
                  >
                    <template #icon>
                      <ExternalLinkIcon />
                    </template>
                  </NButton>
                </NSpace>
              </template>

              <template v-if="field.type === 'string'">
                <NInput
                  v-model:value="configForm.connectionConfig![field.name]"
                  :type="field.name.toLowerCase().includes('key') ? 'password' : 'text'"
                  :placeholder="field.placeholder"
                  :required="field.required"
                  :autocomplete="field.name.toLowerCase().includes('key') ? 'new-password' : 'on'"
                  @update:value="onConnectionConfigChange"
                />
              </template>
              <template v-else-if="field.type === 'number'">
                <NInputNumber
                  v-model:value="configForm.connectionConfig![field.name]"
                  :placeholder="field.placeholder"
                  :required="field.required"
                  @update:value="onConnectionConfigChange"
                />
              </template>
              <template v-else-if="field.type === 'boolean'">
                <NCheckbox
                  v-model:checked="configForm.connectionConfig![field.name]"
                  @update:checked="onConnectionConfigChange"
                >
                  {{ t(field.descriptionKey) }}
                </NCheckbox>
              </template>
            </NFormItem>

            <NSpace v-if="!isCompact" align="center">
              <NButton
                @click="handleTestConnection"
                :loading="isTestingConnection"
                :disabled="!canTestConnection"
                secondary
                type="info"
                size="small"
              >
                <template #icon>
                  <UiLink />
                </template>
                {{ t('image.connection.test') }}
              </NButton>

              <NTag
                v-if="connectionStatus"
                :type="connectionStatus.type as 'success' | 'error' | 'info' | 'warning' | 'default'"
                :bordered="false"
                size="small"
              >
                {{ t(connectionStatus.messageKey) }}
                <span v-if="testResult?.testType" class="image-test-type">
                  ({{ t(testResult.testType === 'image2image' ? 'image.connection.functionTestImageToImage' : 'image.connection.functionTestTextToImage') }})
                </span>
              </NTag>

              <AppPreviewImage
                v-if="testResult?.image && connectionStatus?.type === 'success'"
                :src="testResult.image.url || (testResult.image.b64?.startsWith('data:') ? testResult.image.b64 : `data:${testResult.image.mimeType || 'image/png'};base64,${testResult.image.b64}`)"
                width="32"
                height="32"
                object-fit="cover"
                class="image-test-thumbnail"
                :preview-disabled="false"
                :alt="t('image.connection.testImagePreview')"
              />
            </NSpace>
            <NText v-if="!isCompact && connectionStatus?.detail" depth="3" class="image-test-detail">
              {{ connectionStatus.detail }}
            </NText>
          </section>
          <NDivider v-if="isCompact" class="model-section-divider" />
          <section class="model-section">
            <h3 v-if="!isCompact" class="ui-panel-title">{{ t('image.model.section') }}</h3>
            <NFormItem :label="t('image.model.label')">
              <NSpace class="image-model-picker-row" item-class="image-model-picker-item" align="center">
                <ModelIdSelector
                  data-testid="image-model-id-select"
                  class="image-model-select"
                  v-model:value="configForm.modelId"
                  :options="modelOptions"
                  :group-label="selectedProvider?.name"
                  :placeholder="t('image.model.placeholder')"
                  :loading="isLoadingModels"
                  clearable
                  @update:value="handleModelChange"
                />

                <ThemedTooltip
                  :label="refreshButtonTooltip"
                  :disabled="canRefreshModels"
                  :show-arrow="false"
                >
                  <NButton
                    @click="refreshModels"
                    :loading="isLoadingModels"
                    :aria-label="t('image.model.refreshTooltip')"
                    :disabled="!canRefreshModels"
                    circle
                    secondary
                    type="primary"
                    size="small"
                    class="refresh-model-button"
                  >
                    <template #icon>
                      <UiRefreshCw :size="14" />
                    </template>
                  </NButton>
                </ThemedTooltip>
              </NSpace>
            </NFormItem>


            <NFormItem v-if="selectedModel" :label="t('image.model.capabilities')">
              <NSpace wrap>
                <NTag v-if="selectedModel.capabilities?.text2image" type="success" size="small" :bordered="false">
                  {{ t('image.capability.text2image') }}
                </NTag>
                <NTag v-if="selectedModel.capabilities?.image2image" type="info" size="small" :bordered="false">
                  {{ t('image.capability.image2image') }}
                </NTag>
                <NTag v-if="(selectedModel.capabilities as any)?.highResolution" type="primary" size="small" :bordered="false">
                  {{ t('image.capability.highResolution') }}
                </NTag>
              </NSpace>
            </NFormItem>

            <NFormItem v-if="outputFormatDefinition" :label="t('image.params.outputFormat.label')">
              <NSelect
                data-testid="image-output-format-select"
                :value="outputFormat"
                :options="outputFormatOptions"
                :placeholder="t('localParameters.default')"
                :aria-label="t('image.params.outputFormat.label')"
                clearable
                @update:value="updateOutputFormat"
              />
            </NFormItem>
          </section>
          <NDivider v-if="isCompact" class="model-section-divider" />
          <div class="model-section model-section--advanced">
            <ModelAdvancedSection
              mode="image"
              :provider-type="selectedProviderId"
              :parameter-definitions="advancedParameterDefinitions"
              :param-overrides="advancedParamOverrides"
              @update:paramOverrides="updateAdvancedParamOverrides"
            />
          </div>
        </NForm>
    </form>

    <template #action>
      <div v-if="isCompact" class="image-model-editor-footer">
        <div v-if="connectionStatus || saveError" class="image-model-editor-feedback" role="status">
          <AppPreviewImage
            v-if="testResult?.image && connectionStatus?.type === 'success'"
            :src="testResult.image.url || (testResult.image.b64?.startsWith('data:') ? testResult.image.b64 : `data:${testResult.image.mimeType || 'image/png'};base64,${testResult.image.b64}`)"
            width="40" height="40" object-fit="cover" :preview-disabled="false"
            :alt="t('image.connection.testImagePreview')"
          />
          <NText :type="saveError ? 'error' : connectionStatus?.type" class="image-model-editor-status">
            {{ saveError || (connectionStatus && t(connectionStatus.messageKey)) }}
            <span v-if="!saveError && connectionStatus?.detail" class="image-model-editor-error">{{ connectionStatus.detail }}</span>
          </NText>
        </div>
        <div class="image-model-editor-primary-actions">
          <NButton secondary :loading="isTestingConnection" :disabled="!canTestConnection || isSaving" @click="handleTestConnection">
            {{ t('image.connection.test') }}
          </NButton>
          <NButton data-testid="image-model-save" type="primary" :loading="isSaving" :disabled="!canSave || isTestingConnection" @click="save">
            {{ isEditing ? t('common.update') : t('common.save') }}
          </NButton>
        </div>
      </div>
      <template v-else>
        <ModelNetworkStatus class="model-network-status" />
        <NSpace justify="end" align="center">
          <NButton @click="close()">{{ t('common.cancel') }}</NButton>
          <NButton type="primary" @click="save" :loading="isSaving" :disabled="!canSave">
            {{ isEditing ? t('common.update') : t('common.save') }}
          </NButton>
        </NSpace>
      </template>
    </template>
  </AdaptiveModal>
</template>

<script setup lang="ts">
import ModelIdSelector from './ModelIdSelector.vue'
import { ChevronLeft as UiChevronLeft, RefreshCw as UiRefreshCw, Link as UiLink } from '@lucide/vue'
import AdaptiveModal from './common/AdaptiveModal.vue'
import ModelNetworkStatus from './ModelNetworkStatus.vue'
import { computed, watch, nextTick, h, ref, onBeforeUnmount } from 'vue'

import { useI18n } from 'vue-i18n'
import {
  NSpace, NInput, NInputNumber,
  NCheckbox, NSelect, NButton, NTag, NText,
  NDivider, NForm, NFormItem, useDialog
} from 'naive-ui'
import { useImageModelManager } from '../composables/model/useImageModelManager'
import { useToast } from '../composables/ui/useToast'
import { useConfirmDialog } from '../composables/ui/useConfirmDialog'
import { useWorkspaceLayout } from '../composables/ui/useWorkspaceLayout'
import { useCompactSelectMenu } from '../composables/ui/useSelectMenuViewport'
import { isRunningInElectron, type ImageModelConfig } from '@prompt-optimizer/core'
import ModelAdvancedSection from './ModelAdvancedSection.vue'
import ProviderPillSelect from './ProviderPillSelect.vue'
import ExternalLinkIcon from './icons/ExternalLinkIcon.vue'
import AppPreviewImage from './media/AppPreviewImage.vue'
import ThemedTooltip from './common/ThemedTooltip.vue'


const { t } = useI18n()
const { isCompact } = useWorkspaceLayout()
const toast = useToast()
const dialog = useDialog()
const confirmDialog = useConfirmDialog()
const initialDraft = ref<string>()
const saveError = ref('')
let confirmingClose = false
let draftLoadVersion = 0
onBeforeUnmount(() => { draftLoadVersion += 1 })

// Props
const props = defineProps<{
  show: boolean
  configId?: string
  initialConfig?: ImageModelConfig
}>()
const providerMenu = useCompactSelectMenu(isCompact, computed(() => props.show))

// Emits
const emit = defineEmits<{
  'update:show': [value: boolean]
  'saved': []
}>()

// 使用 composable
const {
  // data
  providers,
  models,
  configs,
  selectedProviderId,
  selectedModelId,
  configForm,

  // UI state
  isLoadingModels,
  isLoadingProviders,
  isTestingConnection,
  isSaving,
  connectionStatus,
  testResult,
  modelLoadingStatus,

  // computed helpers
  selectedProvider,
  selectedModel,
  currentParameterDefinitions,
  isConnectionConfigured,
  canTestConnection,
  canRefreshModels,

  // methods
  onProviderChange: handleProviderChange,
  onConnectionConfigChange,
  onModelChange,
  testConnection: performTestConnection,
  refreshModels: handleRefreshModels,
  updateParamOverrides,
  saveConfig,
  loadConfigs,
  loadProviders,
} = useImageModelManager()

// 计算属性
const isEditing = computed(() => !!props.configId)

const outputFormatDefinition = computed(() =>
  selectedProviderId.value === 'openai'
    ? currentParameterDefinitions.value.find(definition => definition.name === 'output_format' && definition.allowedValues?.includes('gif'))
    : undefined
)
const outputFormat = computed(() => {
  const value = configForm.value.paramOverrides?.output_format
  return typeof value === 'string' && value ? value : null
})
const outputFormatOptions = computed(() =>
  (outputFormatDefinition.value?.allowedValues || []).map((value, index) => ({
    value,
    label: outputFormatDefinition.value?.allowedValueLabelKeys?.[index]
      ? t(outputFormatDefinition.value.allowedValueLabelKeys[index])
      : value.toUpperCase()
  }))
)
const isAdvancedParameterVisible = (name: string) =>
  !outputFormatDefinition.value || (
    name !== 'output_format' && (
      outputFormat.value === 'gif' ||
      !['frame_count', 'frame_duration_ms'].includes(name)
    )
  )
const advancedParameterDefinitions = computed(() =>
  currentParameterDefinitions.value.filter(definition => isAdvancedParameterVisible(definition.name))
)
const advancedParamOverrides = computed(() =>
  Object.fromEntries(Object.entries(configForm.value.paramOverrides || {}).filter(([name]) => isAdvancedParameterVisible(name)))
)
const updateAdvancedParamOverrides = (value: Record<string, unknown>) => {
  const hiddenOverrides = Object.fromEntries(
    Object.entries(configForm.value.paramOverrides || {}).filter(([name]) => !isAdvancedParameterVisible(name))
  )
  updateParamOverrides({ ...hiddenOverrides, ...value })
}
const updateOutputFormat = (value: string | null) => {
  const overrides = { ...configForm.value.paramOverrides }
  if (value === null) {
    delete overrides.output_format
  } else {
    overrides.output_format = value
  }
  updateParamOverrides(overrides)
}

// 获取当前选择的 Provider 的 API Key URL
const currentProviderApiKeyUrl = computed(() => {
  return selectedProvider.value?.apiKeyUrl || null
})

const handleTestConnection = async () => {
  if (isTestingConnection.value) return
  saveError.value = ''
  const runTest = async () => {
    await performTestConnection()
  }

  if (!isRunningInElectron()) {
    if (selectedProvider.value?.corsRestricted) {
      const providerName = selectedProvider.value.name || selectedProvider.value.id || 'Unknown'
      dialog.warning({
        title: t('modelManager.corsRestrictedTag'),
        content: () => h('div', { class: 'image-model-cors-message' }, t('modelManager.corsRestrictedConfirm', { provider: providerName })),
        positiveText: t('common.confirm'),
        negativeText: t('common.cancel'),
        // Don't block dialog close while the async test runs.
        onPositiveClick: () => {
          void runTest()
        }
      })
      return
    }
  }
  await runTest()
}

const providerOptions = computed(() =>
  providers.value.map(p => ({
    label: p.name,
    value: p.id,
    disabled: false
  }))
)

const providerLabelOverrides = computed(() => ({
  'openai-compatible': t('modelManager.provider.openaiCompatibleCustomLabel')
}))

const mobileProviderOptions = computed(() => providerOptions.value.map(option => ({
  ...option,
  label: providerLabelOverrides.value[option.value as keyof typeof providerLabelOverrides.value] || option.label,
})))

const modelOptions = computed(() =>
  models.value.map(m => ({
    label: m.id,
    value: m.id,
    disabled: false
  }))
)

const connectionFields = computed(() => {
  if (!selectedProvider.value?.connectionSchema) return []

  const schema = selectedProvider.value.connectionSchema

  interface ConnectionField {
    name: string
    required: boolean
    type: string
    labelKey: string
    descriptionKey: string
    placeholder: string
  }

  const fields: ConnectionField[] = []

  // 处理必需字段
  for (const fieldName of schema.required) {
    fields.push({
      name: fieldName,
      required: true,
      type: schema.fieldTypes[fieldName] || 'string',
      labelKey: `image.connection.${fieldName}.label`,
      descriptionKey: `image.connection.${fieldName}.description`,
      placeholder: t(`image.connection.${fieldName}.placeholder`)
    })
  }

  // 处理可选字段
  for (const fieldName of schema.optional) {
    fields.push({
      name: fieldName,
      required: false,
      type: schema.fieldTypes[fieldName] || 'string',
      labelKey: `image.connection.${fieldName}.label`,
      descriptionKey: `image.connection.${fieldName}.description`,
      placeholder: fieldName === 'baseURL'
        ? selectedProvider.value.defaultBaseURL
        : t(`image.connection.${fieldName}.placeholder`)
    })
  }

  return fields
})

const refreshButtonTooltip = computed(() => {
  if (canRefreshModels.value) {
    return t('image.model.refreshTooltip')
  }

  if (!selectedProvider.value?.supportsDynamicModels) {
    return t('image.model.refreshDisabledTooltip.dynamicNotSupported')
  }

  if (!isConnectionConfigured.value) {
    return t('image.model.refreshDisabledTooltip.connectionRequired')
  }

  return ''
})

const canSave = computed(() => {
  return configForm.value.name &&
         configForm.value.providerId &&
         configForm.value.modelId &&
         isConnectionConfigured.value
})

const applyDraftConfig = async (draft: ImageModelConfig) => {
  configForm.value = JSON.parse(JSON.stringify({
    ...draft,
    id: '',
    paramOverrides: draft.paramOverrides || {}
  })) as ImageModelConfig
  selectedProviderId.value = draft.providerId
  selectedModelId.value = draft.modelId
  await handleProviderChange(draft.providerId, {
    autoSelectFirstModel: false,
    resetOverrides: false,
    resetConnectionConfig: false
  })
  await nextTick()
}

const loadExistingConfig = async (configId: string, isCurrent: () => boolean) => {
  await loadConfigs()
  if (!isCurrent()) return
  const existing = configs.value.find(c => c.id === configId)
  if (!existing) return

  configForm.value = JSON.parse(JSON.stringify(existing)) as ImageModelConfig
  configForm.value.paramOverrides = configForm.value.paramOverrides || {}
  selectedProviderId.value = existing.providerId
  selectedModelId.value = existing.modelId
  await handleProviderChange(existing.providerId, {
    autoSelectFirstModel: false,
    resetOverrides: false,
    resetConnectionConfig: false
  })
  await nextTick()
}

// Only editable values participate in dirty detection; catalog refreshes may update metadata.
const draftSnapshot = () => JSON.stringify({
  name: configForm.value.name,
  enabled: configForm.value.enabled,
  providerId: configForm.value.providerId,
  modelId: configForm.value.modelId,
  connectionConfig: configForm.value.connectionConfig,
  paramOverrides: configForm.value.paramOverrides,
})

const close = async (saved = false) => {
  const closingVersion = draftLoadVersion
  if (isCompact.value && !saved) {
    if (isSaving.value || confirmingClose) return
    if (initialDraft.value !== undefined && draftSnapshot() !== initialDraft.value) {
      confirmingClose = true
      try {
        const discard = await confirmDialog.warning({
          title: t('common.warning'),
          content: t('workspace.unsavedForm'),
          positiveText: t('common.confirm'),
          negativeText: t('common.cancel'),
        })
        if (!discard || closingVersion !== draftLoadVersion) return
      } finally {
        confirmingClose = false
      }
    }
  }
  draftLoadVersion += 1
  emit('update:show', false)
  resetFormData()
}

const resetFormData = () => {
  initialDraft.value = undefined
  saveError.value = ''
  configForm.value = {
    id: '',
    name: '',
    providerId: '',
    modelId: '',
    enabled: true,
    connectionConfig: {},
    paramOverrides: {}
  }
  selectedProviderId.value = ''
  selectedModelId.value = ''
  models.value = []
  connectionStatus.value = null
  testResult.value = null
  modelLoadingStatus.value = null
}

const onProviderChange = async (providerId: string, autoSelectFirstModel?: boolean) => {
  const previousProviderName = providers.value.find(provider => provider.id === configForm.value.providerId)?.name
  if (!isEditing.value && (!configForm.value.name || configForm.value.name === previousProviderName)) {
    configForm.value.name = providers.value.find(provider => provider.id === providerId)?.name || ''
  }
  await handleProviderChange(providerId, autoSelectFirstModel)
}

const onMobileProviderChange = async (providerId: string) => {
  // NSelect emits when the selected option is tapped again. Keep the current
  // draft intact; only a different provider should reset its model and credentials.
  if (providerId === configForm.value.providerId) return
  await onProviderChange(providerId)
}

const refreshModels = async () => {
  if (!canRefreshModels.value) return

  modelLoadingStatus.value = { type: 'info', messageKey: 'image.model.loading' }

  try {
    await handleRefreshModels()
    modelLoadingStatus.value = {
      type: 'success',
      messageKey: 'image.model.refreshSuccess',
      count: models.value.length
    }
    toast.success(t('image.model.refreshSuccess'))
  } catch (_error) {
    modelLoadingStatus.value = { type: 'error', messageKey: 'image.model.refreshError' }
    toast.error(t('image.model.refreshError'))
  } finally {
    // composable 管理 isLoadingModels
  }
}

// 处理模型变更：无论新建还是编辑模式，切换模型都应用新模型的默认参数
// （编辑模式会合并参数，保留用户已有配置；创建模式会替换参数）
const handleModelChange = (modelId: string) => {
  onModelChange(modelId)
}

const save = async () => {
  if (!canSave.value || isSaving.value) return
  saveError.value = ''

  try {
    const saved = await saveConfig()
    if (!saved) {
      // The shared controller already reports the error. Keep the same draft
      // available for retry instead of treating its caught exception as success.
      saveError.value = t('image.config.saveFailed')
      return
    }
    toast.success(isEditing.value ? t('image.config.updateSuccess') : t('image.config.createSuccess'))
    emit('saved')
    await close(true)
  } catch (_error) {
    console.error('[ImageModelEditModal] Failed to save config:', _error)
    saveError.value = t('image.config.saveFailed')
    toast.error(saveError.value)
  }
}

// A single owner loads the draft once per opened configuration. Responsive changes
// only swap presentation; they must never reinitialize a draft or repeat a request.
watch([() => props.show, () => props.configId, () => props.initialConfig], async ([show, configId, initialConfig]) => {
  const version = ++draftLoadVersion
  const isCurrent = () => version === draftLoadVersion
  if (!show) {
    resetFormData()
    return
  }
  try {
    await loadProviders()
    if (!isCurrent()) return
    if (configId) {
      await loadExistingConfig(configId, isCurrent)
    } else if (initialConfig) {
      await applyDraftConfig(initialConfig)
    } else {
      resetFormData()
      const firstProvider = providers.value[0]
      if (firstProvider) {
        await onProviderChange(firstProvider.id)
        await nextTick()
        if (!isCurrent()) return
        const firstModel = models.value[0]
        if (firstModel) onModelChange(firstModel.id)
      }
    }
    if (isCurrent()) initialDraft.value = draftSnapshot()
  } catch (error) {
    console.error('[ImageModelEditModal] Failed to load config:', error)
  }
}, { immediate: true })
</script>

<style scoped>
:global(.n-modal.image-model-edit-modal) {
  width: 80vw;
  max-width: 820px;
}

:global(.image-model-cors-message) {
  white-space: pre-line;
}

.model-section-divider.n-divider {
  margin: var(--ui-space-3) 0 var(--ui-space-2);
}

.model-section-divider :deep(.n-divider__line) {
  background-color: var(--ui-divider);
}

.model-form--desktop .model-section {
  min-width: 0;
  margin-bottom: var(--ui-space-3);
  padding: var(--ui-space-3) var(--ui-space-4);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-lg);
  background: var(--ui-surface);
}

.model-form--desktop .ui-panel-title {
  margin: 0 0 var(--ui-space-3);
  padding-bottom: var(--ui-space-2);
  border-bottom: 1px solid var(--ui-divider);
}

.model-identity-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(7em, auto);
  gap: var(--ui-space-4);
  align-items: start;
}

.model-form--desktop .model-section--advanced {
  margin-bottom: 0;
  background: var(--ui-surface-subtle);
}

.api-key-link {
  padding: 0 var(--ui-space-1);
}

.image-model-picker-row {
  width: 100%;
}

.image-model-picker-row :deep(.image-model-select) {
  flex: 1;
  min-width: 300px;
  max-width: 500px;
}

.refresh-model-button {
  flex-shrink: 0;
}

.model-network-status {
  margin-bottom: var(--ui-space-2);
}

.image-model-editor-form--compact .model-section-divider {
  margin: var(--ui-space-2) 0;
}

.image-model-editor-form--compact :deep(.image-model-select) {
  flex: initial;
  min-width: 0;
  max-width: none;
  width: 100%;
}

.image-test-type {
  margin-inline-start: var(--ui-space-1);
}

.image-test-thumbnail {
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-xs);
}

.image-test-detail {
  display: block;
  margin-top: var(--ui-space-2);
  color: var(--ui-text-3);
  font-size: var(--ui-text-xs);
}

/* The modal card is teleported; use the explicit compact owner for its public slots. */
:global(.workspace-compact .image-model-edit-modal--compact.adaptive-modal-page > .n-card-header) {
  padding: var(--ui-space-2) var(--ui-space-3);
  min-height: 56px;
}

:global(.workspace-compact .image-model-edit-modal--compact.adaptive-modal-page > .n-card-content) {
  padding: 12px !important;
}

:global(.workspace-compact .image-model-edit-modal--compact.adaptive-modal-page > .n-card__footer),
:global(.workspace-compact .image-model-edit-modal--compact.adaptive-modal-page > .n-card__action) {
  padding: 10px var(--ui-space-3) max(10px, env(safe-area-inset-bottom));
}

.image-model-editor-heading {
  display: flex;
  align-items: center;
  gap: var(--ui-space-1);
  min-width: 0;
  font-size: var(--ui-text-lg);
}

.image-model-editor-form--compact :deep(.n-form-item) {
  --n-label-height: auto;
  --n-label-padding: 0 0 5px;
  --n-blank-height: 36px;
  min-width: 0;
  margin-bottom: 10px;
}

.image-model-editor-form--compact :deep(.image-model-picker-row .image-model-picker-item:has(> .image-model-select)) {
  flex: 1 1 0%;
}

.image-model-editor-identity {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: var(--ui-space-3);
}

.image-model-editor-footer {
  display: grid;
  gap: var(--ui-space-2);
}

.image-model-editor-primary-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}

.image-model-editor-feedback {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: var(--ui-text-xs);
}

.image-model-editor-status {
  min-width: 0;
  overflow-wrap: anywhere;
}

.image-model-editor-error {
  display: block;
  max-height: 64px;
  overflow-y: auto;
}
</style>
