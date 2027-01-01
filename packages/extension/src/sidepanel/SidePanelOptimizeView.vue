<template>
  <div class="sp-optimize" data-testid="sp-optimize-view">
    <div class="sp-mode-bar" role="group" :aria-label="t('favorites.dialog.optimizationModeLabel')">
      <button
        v-for="item in modeOptions"
        :key="item.value"
        type="button"
        class="sp-mode-bar__btn"
        :aria-pressed="mode === item.value"
        :data-testid="`sp-mode-${item.value}`"
        @click="emit('update:mode', item.value)"
      >
        {{ item.label }}
      </button>
    </div>

    <NSelect
      v-if="modelOptions.length > 0"
      :value="selectedModelKey || null"
      :options="modelOptions"
      size="small"
      filterable
      class="sp-model-select"
      :placeholder="t('model.select.placeholder')"
      :disabled="optimizing"
      data-testid="sp-model-select"
      @update:value="(val: string | null) => { selectedModelKey = val || '' }"
      @focus="refreshModels"
    />

    <div v-else-if="modelsLoaded" class="sp-setup-strip" data-testid="sp-no-model-strip">
      <span class="sp-setup-strip__text">{{ t('workspace.sidepanel.noModelHint') }}</span>
      <NButton size="tiny" type="primary" secondary data-testid="sp-go-configure-model" @click="emit('open-full-tab')">
        {{ t('workspace.sidepanel.goConfigure') }}
      </NButton>
    </div>

    <div class="sp-input-box">
      <NInput
        v-model:value="promptText"
        type="textarea"
        :autosize="{ minRows: 4, maxRows: 8 }"
        clearable
        show-count
        :disabled="optimizing"
        :placeholder="inputPlaceholder"
        data-testid="sp-prompt-input"
        @keydown="handleInputKeydown"
      />
      <div class="sp-input-controls">
        <NSelect
          :value="selectedTemplateId"
          :options="templateOptions"
          size="small"
          filterable
          class="sp-template-select"
          :placeholder="t('template.select')"
          :disabled="optimizing"
          data-testid="sp-template-select"
          @update:value="(val: string | null) => { selectedTemplateId = val || null }"
          @focus="refreshTemplates"
        />
        <NButton
          v-if="!optimizing"
          type="primary"
          size="small"
          class="sp-optimize-btn"
          :disabled="!canOptimize"
          data-testid="sp-optimize-btn"
          @click="runOptimize"
        >
          {{ t('workspace.sidepanel.optimizeAction') }}
        </NButton>
        <NButton
          v-else
          type="warning"
          secondary
          size="small"
          class="sp-optimize-btn"
          data-testid="sp-stop-btn"
          @click="stopStreaming"
        >
          {{ t('workspace.sidepanel.stopAction') }}
        </NButton>
      </div>
    </div>

    <section class="sp-result-card" data-testid="sp-result-card">
      <div class="sp-result-header">
        <span class="sp-result-title">
          {{ t('workspace.sidepanel.resultTitle') }}
          <NSpin v-if="optimizing" :size="12" class="sp-result-spinner" />
        </span>
        <div class="sp-result-actions">
          <NButton
            size="tiny"
            :type="optimizedText ? 'primary' : 'default'"
            :secondary="Boolean(optimizedText)"
            :quaternary="!optimizedText"
            :disabled="!optimizedText"
            data-testid="sp-copy-result"
            @click="copyResult"
          >
            {{ t('common.copy') }}
          </NButton>
          <NButton
            size="tiny"
            quaternary
            :disabled="!optimizedText"
            data-testid="sp-save-result-fav"
            @click="emit('save-favorite', { content: optimizedText, mode })"
          >
            {{ t('favorites.button.favorite') }}
          </NButton>
          <NButton
            size="tiny"
            quaternary
            data-testid="sp-compare-full-tab"
            @click="emit('open-full-tab')"
          >
            {{ t('workspace.sidepanel.compareInFullTab') }}
          </NButton>
        </div>
      </div>

      <NAlert v-if="errorMessage" type="error" :show-icon="false" class="sp-error-alert" data-testid="sp-optimize-error">
        {{ errorMessage }}
      </NAlert>

      <div class="sp-result-body">
        <pre v-if="optimizedText" class="sp-result-text" data-testid="sp-result-text">{{ optimizedText }}</pre>
        <div v-else class="sp-result-empty">{{ t('workspace.sidepanel.resultEmpty') }}</div>
      </div>

      <div v-if="optimizedText && !optimizing" class="sp-iterate-bar">
        <NInput
          v-model:value="iterateText"
          size="small"
          clearable
          :placeholder="t('workspace.sidepanel.iteratePlaceholder')"
          data-testid="sp-iterate-input"
          @keydown.enter.prevent="runIterate"
        />
        <NButton
          size="small"
          secondary
          :disabled="!iterateText.trim() || !selectedModelKey"
          data-testid="sp-iterate-btn"
          @click="runIterate"
        >
          {{ t('workspace.sidepanel.iterateAction') }}
        </NButton>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, toRef, watch } from 'vue'
import {
  DataTransformer,
  getProviderDisplayName,
  getTextModelConfigDisplayName,
  NAlert,
  NButton,
  NInput,
  NSelect,
  NSpin,
  useI18n,
  useToast,
  type AppServices,
  type ModelSelectOption,
} from '@prompt-optimizer/ui'
import type { SidePanelOptimizeMode } from './types'
import { useSidePanelOptimizeSession } from './useSidePanelOptimizeSession'

const props = defineProps<{
  services: AppServices
  mode: SidePanelOptimizeMode
}>()

const emit = defineEmits<{
  'update:mode': [mode: SidePanelOptimizeMode]
  'save-favorite': [payload: { content: string; mode: SidePanelOptimizeMode }]
  'open-full-tab': []
}>()

const { t } = useI18n()
const toast = useToast()

const {
  promptText,
  optimizedText,
  selectedModelKey,
  selectedTemplateId,
  selectedIterateTemplateId,
  persistActiveSession,
  persistHistoryRecord,
  cancelScheduledSave,
} = useSidePanelOptimizeSession(toRef(props, 'mode'), toRef(props, 'services'))

const modeOptions = computed<Array<{ value: SidePanelOptimizeMode; label: string }>>(() => [
  { value: 'user', label: t('workspace.sidepanel.modeUser') },
  { value: 'system', label: t('workspace.sidepanel.modeSystem') },
  { value: 'text2image', label: t('workspace.sidepanel.modeText2Image') },
  { value: 'video', label: t('workspace.sidepanel.modeVideo') },
])

const inputPlaceholder = computed(() => {
  if (props.mode === 'system') return t('workspace.sidepanel.inputPlaceholderSystem')
  if (props.mode === 'text2image') return t('workspace.sidepanel.inputPlaceholderText2Image')
  if (props.mode === 'video') return t('workspace.sidepanel.inputPlaceholderVideo')
  return t('workspace.sidepanel.inputPlaceholderUser')
})

const modelOptions = ref<ModelSelectOption[]>([])
const modelsLoaded = ref(false)
const templateOptions = ref<Array<{ label: string; value: string }>>([])
const optimizing = ref(false)
const errorMessage = ref('')
const iterateText = ref('')
let activeAbort: AbortController | null = null

const canOptimize = computed(() => Boolean(promptText.value.trim() && selectedModelKey.value && !optimizing.value))

const refreshModels = async () => {
  try {
    await props.services.modelManager.ensureInitialized()
    const enabled = await props.services.modelManager.getEnabledModels()
    modelOptions.value = DataTransformer.modelsToSelectOptions(enabled, {
      getProviderName: (model) => getProviderDisplayName(model.providerMeta, t),
      getModelName: (model) => getTextModelConfigDisplayName(model, t),
    })
    const keys = new Set(modelOptions.value.map((opt) => opt.value))
    if (modelOptions.value.length > 0 && (!selectedModelKey.value || !keys.has(selectedModelKey.value))) {
      selectedModelKey.value = modelOptions.value[0].value
    }
  } catch (error) {
    console.warn('[SidePanelOptimizeView] Failed to load models:', error)
    modelOptions.value = []
  } finally {
    modelsLoaded.value = true
  }
}

const getOptimizeTemplateType = (mode: SidePanelOptimizeMode) => {
  if (mode === 'system') return 'optimize' as const
  if (mode === 'text2image') return 'text2imageOptimize' as const
  if (mode === 'video') return 'videoOptimize' as const
  return 'userOptimize' as const
}

const getIterateTemplateType = (mode: SidePanelOptimizeMode) => {
  if (mode === 'text2image') return 'imageIterate' as const
  if (mode === 'video') return 'videoIterate' as const
  return 'iterate' as const
}

const refreshTemplates = async () => {
  try {
    const type = getOptimizeTemplateType(props.mode)
    const templates = await props.services.templateManager.listTemplatesByType(type)
    templateOptions.value = templates.map((tpl) => ({
      label: tpl.name,
      value: tpl.id,
    }))
    const ids = new Set(templateOptions.value.map((opt) => opt.value))
    if (templateOptions.value.length > 0 && (!selectedTemplateId.value || !ids.has(selectedTemplateId.value))) {
      selectedTemplateId.value = templateOptions.value[0].value
    }
  } catch (error) {
    console.warn('[SidePanelOptimizeView] Failed to load templates:', error)
    templateOptions.value = []
  }
}

const stopStreaming = () => {
  activeAbort?.abort()
  activeAbort = null
  optimizing.value = false
}

const runOptimize = async () => {
  const input = promptText.value.trim()
  const runMode = props.mode
  const modelKey = selectedModelKey.value
  const templateId = selectedTemplateId.value || ''
  if (!input || !modelKey || optimizing.value) return
  errorMessage.value = ''
  optimizing.value = true
  optimizedText.value = ''
  activeAbort = new AbortController()
  let accumulated = ''

  try {
    const videoContext = runMode === 'video'
      ? { advancedContext: { variables: { hasReferenceImages: '', hasFrameImages: '', referenceRoles: '' } } }
      : {}
    await props.services.promptService.optimizePromptStream(
      {
        optimizationMode: runMode === 'system' ? 'system' : 'user',
        targetPrompt: input,
        modelKey,
        templateId: templateId || undefined,
        ...videoContext,
      },
      {
        signal: activeAbort.signal,
        onToken: (token) => {
          accumulated += token
          optimizedText.value = accumulated
        },
        onComplete: async () => {
          optimizing.value = false
          activeAbort = null
          await persistHistoryRecord({
            mode: runMode,
            originalPrompt: input,
            optimizedPrompt: accumulated,
            modelKey,
            templateId,
          })
          await persistActiveSession(runMode)
        },
        onError: (err) => {
          optimizing.value = false
          activeAbort = null
          if ((err as { name?: string })?.name !== 'AbortError') {
            errorMessage.value = err.message || String(err)
          }
        },
      },
    )
  } catch (err) {
    if ((err as { name?: string })?.name !== 'AbortError') {
      errorMessage.value = err instanceof Error ? err.message : String(err)
    }
  } finally {
    optimizing.value = false
    activeAbort = null
    void persistActiveSession(runMode)
  }
}

const runIterate = async () => {
  const instruction = iterateText.value.trim()
  const baseResult = optimizedText.value.trim()
  const runMode = props.mode
  const modelKey = selectedModelKey.value
  if (!instruction || !baseResult || !modelKey || optimizing.value) return
  errorMessage.value = ''
  optimizing.value = true
  activeAbort = new AbortController()
  let accumulated = ''

  try {
    let iterateTemplateId = selectedIterateTemplateId.value
    if (!iterateTemplateId) {
      const iterateType = getIterateTemplateType(runMode)
      const iterateTemplates = await props.services.templateManager.listTemplatesByType(iterateType)
      iterateTemplateId = iterateTemplates[0]?.id || 'iterate'
    }
    const videoContextData = runMode === 'video'
      ? { variables: { hasReferenceImages: '', hasFrameImages: '', referenceRoles: '' } }
      : undefined
    const originalInput = promptText.value.trim() || baseResult
    await props.services.promptService.iteratePromptStream(
      originalInput,
      baseResult,
      instruction,
      modelKey,
      {
        signal: activeAbort.signal,
        onToken: (token) => {
          accumulated += token
          optimizedText.value = accumulated
        },
        onComplete: async () => {
          iterateText.value = ''
          optimizing.value = false
          activeAbort = null
          await persistHistoryRecord({
            mode: runMode,
            originalPrompt: originalInput,
            optimizedPrompt: accumulated,
            modelKey,
            templateId: iterateTemplateId,
            iterationNote: instruction,
          })
          await persistActiveSession(runMode)
        },
        onError: (err) => {
          optimizing.value = false
          activeAbort = null
          if ((err as { name?: string })?.name !== 'AbortError') {
            errorMessage.value = err.message || String(err)
          }
        },
      },
      iterateTemplateId,
      videoContextData,
    )
  } catch (err) {
    if ((err as { name?: string })?.name !== 'AbortError') {
      errorMessage.value = err instanceof Error ? err.message : String(err)
    }
  } finally {
    optimizing.value = false
    activeAbort = null
    void persistActiveSession(runMode)
  }
}

const handleInputKeydown = (event: KeyboardEvent) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    void runOptimize()
  }
}

const copyResult = async () => {
  const text = optimizedText.value
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    toast.success(t('favorites.manager.actions.copySuccess'))
  } catch {
    toast.error(t('favorites.manager.actions.copyFailed'))
  }
}

watch(() => props.mode, () => {
  errorMessage.value = ''
  void refreshTemplates()
  if (modelOptions.value.length > 0 && !selectedModelKey.value) {
    selectedModelKey.value = modelOptions.value[0].value
  }
})

const handleExternalRefreshModels = () => { void refreshModels() }
const handleExternalRefreshTemplates = () => { void refreshTemplates() }
const handleWindowFocusOrVisible = () => {
  if (typeof document !== 'undefined' && document.hidden) return
  void refreshModels()
  void refreshTemplates()
}

onMounted(() => {
  void refreshModels()
  void refreshTemplates()
  window.addEventListener('basic-workspace-refresh-text-models', handleExternalRefreshModels)
  window.addEventListener('basic-workspace-refresh-templates', handleExternalRefreshTemplates)
  window.addEventListener('focus', handleWindowFocusOrVisible)
  document.addEventListener('visibilitychange', handleWindowFocusOrVisible)
})

onBeforeUnmount(() => {
  stopStreaming()
  cancelScheduledSave()
  window.removeEventListener('basic-workspace-refresh-text-models', handleExternalRefreshModels)
  window.removeEventListener('basic-workspace-refresh-templates', handleExternalRefreshTemplates)
  window.removeEventListener('focus', handleWindowFocusOrVisible)
  document.removeEventListener('visibilitychange', handleWindowFocusOrVisible)
})

defineExpose({ persistActiveSession, refreshModels, refreshTemplates })
</script>

<style scoped>
.sp-optimize {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
  padding: 10px 12px 12px;
  box-sizing: border-box;
  overflow: hidden;
}

.sp-mode-bar {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 2px;
  padding: 2px;
  border-radius: 8px;
  background: var(--ui-surface-subtle);
  border: 1px solid var(--ui-border);
  flex-shrink: 0;
}

.sp-mode-bar__btn {
  border: 0;
  background: transparent;
  color: var(--ui-text-2);
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  padding: 5px 4px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.sp-mode-bar__btn:hover {
  color: var(--ui-text-1);
}

.sp-mode-bar__btn[aria-pressed="true"] {
  background: var(--ui-surface);
  color: var(--ui-text-1);
  font-weight: 650;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.sp-model-select {
  flex-shrink: 0;
}

.sp-setup-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--ui-surface-subtle);
  border: 1px dashed var(--ui-border);
  font-size: 12px;
  color: var(--ui-text-2);
  flex-shrink: 0;
}

.sp-setup-strip__text {
  min-width: 0;
  line-height: 1.4;
}

.sp-input-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}

.sp-input-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.sp-template-select {
  flex: 1;
  min-width: 0;
}

.sp-optimize-btn {
  flex-shrink: 0;
  min-width: 76px;
}

.sp-result-card {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  background: var(--ui-surface);
  overflow: hidden;
}

.sp-result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 10px;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-surface-subtle);
  flex-shrink: 0;
}

.sp-result-title {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: 600;
  color: var(--ui-text-2);
}

.sp-result-actions {
  display: inline-flex;
  align-items: center;
  gap: 2px;
}

.sp-error-alert {
  margin: 8px 10px 0;
  flex-shrink: 0;
}

.sp-result-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 12px;
}

.sp-result-text {
  margin: 0;
  font-family: inherit;
  font-size: 13.5px;
  line-height: 1.65;
  color: var(--ui-text-1);
  white-space: pre-wrap;
  word-break: break-word;
}

.sp-result-empty {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  font-size: 12.5px;
  color: var(--ui-text-3);
  padding: 12px;
}

.sp-iterate-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 10px;
  border-top: 1px solid var(--ui-border);
  background: var(--ui-surface-subtle);
  flex-shrink: 0;
}
</style>
