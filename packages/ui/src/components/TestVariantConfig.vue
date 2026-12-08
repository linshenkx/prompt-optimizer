<template>
  <div class="test-variant-config" :class="{ 'test-variant-config--running': running }" :data-feedback-tone="feedbackTone || undefined">
    <div class="test-variant-config__source">
      <span :key="feedbackKey" class="test-variant-config__letter ui-index-badge">{{ label }}</span>
      <TestPanelVersionSelect
        :value="version" :options="sourceOptions" :disabled="disabled"
        appearance="text" :test-id="versionTestId"
        :preview-source="previewSource" @preview="emit('preview')"
        @update:value="emit('update:version', $event)"
      />
      <span v-if="!hideRun" class="test-variant-config__run-trigger" :title="runTooltip || t('test.layout.runThisColumn')">
        <NButton quaternary size="small" class="test-variant-config__run"
          :loading="running" :disabled="runDisabled ?? (disabled && !running)" :data-testid="runTestId"
          :aria-label="`${label} ${t('test.layout.runThisColumn')}`"
          @click="emit('run')"><template #icon><Play /></template></NButton>
      </span>
    </div>
    <div v-if="!hideModel" class="test-variant-config__model">
      <slot name="model">
        <TextModelSelector parameters :model-value="modelKey" :options="options || []"
          :aria-label="label + ' ' + t('test.model')" :data-testid="modelTestId"
          :disabled="disabled" size="small"
          @update:model-value="emit('update:modelKey', $event)"
          @focus="refreshModels?.()" @config="emit('config')" />
      </slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'
import { Play } from '@lucide/vue'
import type { ModelSelectOption } from '../types/select-options'
import type { TestPanelVersionOption } from '../utils/testPanelVersion'
import TextModelSelector from './TextModelSelector.vue'
import TestPanelVersionSelect from './TestPanelVersionSelect.vue'

const props = defineProps<{
  label: string
  version: string | number
  versionOptions: TestPanelVersionOption[]
  previewSource?: () => { content: string; title?: string }
  modelKey: string
  options?: ModelSelectOption[]
  disabled?: boolean
  hideModel?: boolean
  hideRun?: boolean
  runDisabled?: boolean
  runTooltip?: string
  running?: boolean
  feedbackTone?: 'change' | 'error' | null
  feedbackKey?: number
  refreshModels?: () => Promise<void>
  versionTestId: string
  modelTestId: string
  runTestId: string
}>()
const emit = defineEmits<{
  'update:version': [value: string | number]
  'update:modelKey': [value: string]
  preview: []
  run: []
  config: []
}>()
const { t } = useI18n()
const sourceOptions = computed(() => props.versionOptions.map(option => {
  const replacement = option.value === 'workspace' ? t('workspace.optimizeWorkspace')
    : option.value === 0 ? t('promptOptimizer.originalPrompt') : null
  return replacement ? { ...option, label: replacement,
    fullLabel: option.fullLabel.replace(option.label, replacement) } : option
}))
</script>

<style scoped>
.test-variant-config { min-width: 0; display: grid; gap: 6px; }
.test-variant-config__source { display: flex; align-items: center; gap: 6px; min-width: 0; height: 28px; }
.test-variant-config__letter { flex: none; }
.test-variant-config__source > :deep(.test-panel-version-select) { flex: 1; min-width: 0; width: 0; }
.test-variant-config__run {
  flex: none;
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: var(--ui-radius-sm);
  color: var(--ui-text-2);
}
.test-variant-config__run:not(:disabled):hover {
  color: var(--ui-accent);
  background-color: var(--ui-accent-soft);
}
.test-variant-config__run-trigger { flex: none; display: inline-flex; }
.test-variant-config__model { min-width: 0; }
.test-variant-config__select { min-width: 0; }
.test-variant-config[data-feedback-tone='error'] { outline: 1px solid var(--ui-error); outline-offset: 3px; border-radius: var(--ui-radius-xs); }
.test-variant-config[data-feedback-tone='change'] .test-variant-config__letter { animation: test-source-change 780ms var(--ui-ease); }
.test-variant-config--running .test-variant-config__letter {
  box-shadow: 0 0 0 2px var(--ui-accent-soft);
  animation: test-variant-running-pulse 1.5s ease-in-out infinite;
}
.test-variant-config--running .test-variant-config__run {
  color: var(--ui-accent);
  background-color: var(--ui-accent-soft);
}
@keyframes test-variant-running-pulse {
  0%, 100% { box-shadow: 0 0 0 2px var(--ui-accent-soft); }
  50% { box-shadow: 0 0 0 4px transparent; }
}
@keyframes test-source-change { 30% { opacity: 0.45; } }
@media (prefers-reduced-motion: reduce) {
  .test-variant-config[data-feedback-tone='change'] .test-variant-config__letter,
  .test-variant-config--running .test-variant-config__letter { animation: none; }
}
</style>
