<template>
  <TestSourceLinkedCard
    class="compact-original-card collapsible-source-card"
    :feedback-key="feedbackKey"
    :feedback-tone="feedbackTone"
    :source-tone="sourceTone"
  >
    <NFlex
      v-if="collapsed"
      class="source-summary-heading"
      justify="space-between"
      align="center"
      :wrap="false"
    >
      <NFlex class="source-summary-group" align="center" :size="8">
        <span class="source-summary-title ui-panel-title">{{ title }}</span>
        <NText v-if="summary" class="source-summary-text" depth="3">
          {{ summary }}
        </NText>
        <slot name="summary-extra" />
      </NFlex>
      <NButton
        quaternary
        size="small"
        :title="expandTitle || t('common.expand')"
        :aria-label="expandTitle || t('common.expand')"
        @click="emit('update:collapsed', false)"
      >
        <template #icon>
          <NIcon :size="16">
            <UiChevronDown />
          </NIcon>
        </template>
      </NButton>
    </NFlex>

    <div v-show="!collapsed" class="workspace-input-panel">
      <slot />
    </div>
  </TestSourceLinkedCard>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { NButton, NFlex, NIcon, NText } from 'naive-ui'
import { ChevronDown as UiChevronDown } from '@lucide/vue'
import TestSourceLinkedCard from '../TestSourceLinkedCard.vue'
import type { TestPanelVersionSourceTone } from '../../utils/testPanelVersion'

withDefaults(
  defineProps<{
    collapsed: boolean
    title: string
    summary?: string
    expandTitle?: string
    feedbackKey?: number
    feedbackTone?: 'change' | 'error' | null
    sourceTone?: TestPanelVersionSourceTone
  }>(),
  {
    summary: '',
    expandTitle: '',
    feedbackKey: 0,
    feedbackTone: null,
    sourceTone: 'original',
  },
)

const emit = defineEmits<{
  'update:collapsed': [value: boolean]
}>()

const { t } = useI18n()
</script>

<style scoped>
.collapsible-source-card {
  flex-shrink: 0;
}

.source-summary-group {
  min-width: 0;
}

.source-summary-text {
  font-size: var(--ui-text-xs);
  color: var(--ui-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
