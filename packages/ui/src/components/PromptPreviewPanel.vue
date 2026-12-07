<template>
  <AdaptiveModal
    v-model:show="visible"
    preset="card"
    :title="$t('contextMode.preview.title')"
    class="prompt-preview-modal"
    :segmented="{ content: 'soft', footer: 'soft' }"
  >
    <div class="preview-sections">
      <!-- 变量统计信息 -->
      <NCard class="preview-section" size="small" :title="$t('contextMode.preview.stats')">
        <div class="preview-tags">
          <NTag :bordered="false" type="info">
            {{ $t('contextMode.preview.totalVars') }}: {{ variableStats.total }}
          </NTag>
          <NTag :bordered="false" type="success">
            {{ $t('contextMode.preview.providedVars') }}: {{ variableStats.provided }}
          </NTag>
          <NTag v-if="variableStats.missing > 0" :bordered="false" type="warning">
            {{ $t('contextMode.preview.missingVars') }}: {{ variableStats.missing }}
          </NTag>
        </div>
      </NCard>

      <!-- 缺失变量警告 -->
      <NCard
        v-if="hasMissingVariables"
        class="preview-section"
        size="small"
        :title="$t('contextMode.preview.missingVarsWarning')"
        :segmented="{ content: true }"
      >
        <div class="preview-tags">
          <NTag
            v-for="varName in missingVariables"
            :key="varName"
            type="warning"
            :bordered="false"
          >
            <span v-text="`{{${varName}}}`"></span>
          </NTag>
        </div>
        <template #footer>
          <NText depth="3" class="preview-hint">
            {{ $t('contextMode.preview.missingVarsHint') }}
          </NText>
        </template>
      </NCard>

      <!-- 预览内容 -->
      <NCard class="preview-section" size="small" :title="$t('contextMode.preview.renderedContent')">
        <NScrollbar class="preview-scroll ui-subtle-surface">
          <div class="preview-content">
            {{ previewContent || $t('contextMode.preview.emptyContent') }}
          </div>
        </NScrollbar>
      </NCard>

      <!-- 模式说明 -->
      <NCard class="preview-section" size="small" :title="$t('contextMode.preview.modeExplanation')">
        <NText depth="2" class="preview-explanation">
          <template v-if="contextMode === 'user' && renderPhase === 'optimize'">
            {{ $t('contextMode.preview.userOptimizeHint') }}
          </template>
          <template v-else-if="contextMode === 'system' && renderPhase === 'optimize'">
            {{ $t('contextMode.preview.systemOptimizeHint') }}
          </template>
          <template v-else>
            {{ $t('contextMode.preview.testPhaseHint') }}
          </template>
        </NText>
      </NCard>
    </div>

    <template #footer>
      <NFlex justify="end">
        <NButton @click="visible = false">
          {{ $t('common.close') }}
        </NButton>
      </NFlex>
    </template>
  </AdaptiveModal>
</template>

<script setup lang="ts">
import AdaptiveModal from './common/AdaptiveModal.vue'
import { ref, watch } from 'vue'

import {

  NCard,
  NFlex,
  NTag,
  NText,
  NButton,
  NScrollbar
} from 'naive-ui'
import type { ContextMode } from '@prompt-optimizer/core'

const props = defineProps<{
  /** 预览内容 */
  previewContent: string
  /** 缺失的变量 */
  missingVariables: string[]
  /** 是否有缺失变量 */
  hasMissingVariables: boolean
  /** 变量统计 */
  variableStats: {
    total: number
    builtin: number
    custom: number
    missing: number
    provided: number
  }
  /** 上下文模式 */
  contextMode: ContextMode
  /** 渲染阶段 */
  renderPhase: 'optimize' | 'test'
  /** 是否显示 */
  show: boolean
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
}>()

const visible = ref(props.show)

watch(
  () => props.show,
  (newValue) => {
    visible.value = newValue
  }
)

watch(visible, (newValue) => {
  emit('update:show', newValue)
})
</script>

<style scoped>
/* AdaptiveModal forwards this class to Naive UI's teleported card. */
:global(.n-card.prompt-preview-modal) {
  width: 80%;
  max-width: 1200px;
}

.preview-sections {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--ui-space-3);
}

.preview-section {
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-md);
}

.preview-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ui-space-2);
  font-variant-numeric: tabular-nums;
}

.preview-tags :deep(.n-tag) {
  max-width: 100%;
  height: auto;
  min-height: var(--n-height);
  white-space: normal;
  overflow-wrap: anywhere;
  color: var(--ui-text-1);
  border-radius: var(--ui-radius-sm);
}

.preview-hint {
  color: var(--ui-text-3);
  font-size: var(--ui-text-sm);
}

.preview-explanation {
  color: var(--ui-text-2);
  font-size: var(--ui-text-base);
}

.preview-section :deep(.preview-scroll) {
  max-height: 400px;
  box-sizing: border-box;
}

.preview-content {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: var(--ui-font-mono);
  font-size: var(--ui-text-base);
  line-height: 1.6;
  color: var(--ui-text-1);
  padding: var(--ui-space-3);
}
</style>
