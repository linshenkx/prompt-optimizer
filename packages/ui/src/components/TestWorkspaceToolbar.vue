<template>
  <component :is="embedded ? 'div' : NCard" class="test-global-controls" :size="embedded ? undefined : 'small'"
    :content-style="!compact && !embedded ? { padding: 'var(--ui-space-2) var(--ui-space-3)' } : undefined">
    <div class="test-workspace-toolbar test-area-top" :class="{ 'test-workspace-toolbar--compact': compact }">
      <slot name="leading"><div class="test-group-count">
        <span class="test-area-label ui-section-label">{{ t(compact ? 'workspace.testGroups' : 'test.title') }}</span>
        <NRadioGroup :value="count" size="small" :disabled="running"
          :aria-label="t('workspace.testGroups')" @update:value="updateCount">
          <NRadioButton v-for="value in [2, 3, 4]" :key="value" :value="value"
            :disabled="value === 4 && !canUseFourColumns"
            :data-testid="columnTestIdPrefix ? `${columnTestIdPrefix}-${value}` : undefined">{{ value }}</NRadioButton>
        </NRadioGroup>
      </div></slot>
      <div v-if="!compact && $slots.comparison" class="test-comparison-entry"><slot name="comparison" /></div>
      <div v-if="!compact" class="test-global-actions">
        <div
          ref="variablesSlotRef"
          class="test-variables-slot"
          data-testid="test-variables-toolbar-slot"
        />
        <slot name="actions" />
        <slot name="evaluation" />
        <NButton type="primary" :secondary="runSecondary" size="small" :loading="running" :disabled="running || runDisabled"
          :data-testid="runTestId" @click="emit('run')">{{ runText || t('test.layout.runAll') }}</NButton>
        <DocHelpButton
          v-if="helpTopic !== false"
          :topic="helpTopic"
          :test-id="`${helpTopic}-help-button`"
        />
        <slot name="utility" />
      </div>
      <Teleport v-if="compact && $slots.utility" defer to="#compact-workspace-tools">
        <slot name="utility" />
      </Teleport>
    </div>
  </component>
</template>

<script setup lang="ts">
import { inject, onBeforeUnmount, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NRadioButton, NRadioGroup } from 'naive-ui'
import DocHelpButton from './common/DocHelpButton.vue'
import type { DocHelpTopic } from '../docs/site-docs'
import { TEST_VARIABLES_TOOLBAR_TARGET_KEY } from '../composables/variable/testVariablesToolbarContext'
withDefaults(defineProps<{
  count?: number
  running?: boolean
  compact?: boolean
  embedded?: boolean
  canUseFourColumns?: boolean
  runText?: string
  runDisabled?: boolean
  runSecondary?: boolean
  runTestId: string
  columnTestIdPrefix?: string
  helpTopic?: DocHelpTopic | false
}>(), {
  helpTopic: 'testing-evaluation',
})
const emit = defineEmits<{ 'update:count': [value: 2 | 3 | 4]; run: [] }>()
const updateCount = (value: unknown) => {
  if (value === 2 || value === 3 || value === 4) emit('update:count', value)
}
const { t } = useI18n()
const variablesSlotRef = ref<HTMLElement | null>(null)
const variablesToolbarTarget = inject(TEST_VARIABLES_TOOLBAR_TARGET_KEY, null)
watch(variablesSlotRef, (el) => {
  if (variablesToolbarTarget) variablesToolbarTarget.value = el
}, { immediate: true })
onBeforeUnmount(() => {
  if (variablesToolbarTarget && variablesToolbarTarget.value === variablesSlotRef.value) {
    variablesToolbarTarget.value = null
  }
})
</script>

<style scoped>
.test-global-controls { flex-shrink: 0; }
.test-workspace-toolbar { display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; }
.test-group-count { display: flex; align-items: center; gap: 8px; flex: none; }
.test-area-label { white-space: nowrap; }
.test-group-count :deep(.n-radio-button) {
  min-width: 26px;
  padding: 0 8px;
  font-size: var(--ui-text-xs);
  font-variant-numeric: tabular-nums;
}
.test-comparison-entry { flex: 1 1 0; min-width: 28px; }
.test-global-actions { display: flex; align-items: center; gap: 6px; flex: none; margin-inline-start: auto; }
.test-global-actions :deep(.n-button) { font-size: var(--ui-text-sm); }
.test-workspace-toolbar:not(.test-workspace-toolbar--compact),
.test-global-actions { flex-wrap: wrap; }
.test-global-actions { max-width: 100%; justify-content: flex-end; }
.test-variables-slot { display: inline-flex; align-items: center; }
.test-variables-slot:empty { display: none; }
</style>
