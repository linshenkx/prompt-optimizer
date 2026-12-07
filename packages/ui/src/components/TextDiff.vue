<template>
  <div class="text-diff">
    <div v-if="compareResult && (compareResult.summary.additions || compareResult.summary.deletions)" class="text-diff__summary">
      <span v-if="compareResult.summary.additions > 0" class="text-diff__count diff-added">
        +{{ compareResult.summary.additions }}
      </span>
      <span v-if="compareResult.summary.deletions > 0" class="text-diff__count diff-removed">
        -{{ compareResult.summary.deletions }}
      </span>
    </div>

    <NScrollbar class="text-diff-content">
      <div v-if="compareResult" class="diff-text">
        <span
          v-for="fragment in compareResult.fragments"
          :key="fragment.index"
          :class="getFragmentClass(fragment.type)"
          class="text-fragment"
        >{{ fragment.text }}</span>
      </div>
    </NScrollbar>
  </div>
</template>

<script setup lang="ts">
import { NScrollbar } from 'naive-ui'
import type { CompareResult, ChangeType } from '@prompt-optimizer/core'

interface Props {
  originalText: string
  optimizedText: string
  compareResult: CompareResult
}

defineProps<Props>()

const getFragmentClass = (type: ChangeType): string => {
  switch (type) {
    case 'added':
      return 'diff-added'
    case 'removed':
      return 'diff-removed'
    case 'unchanged':
    default:
      return 'diff-unchanged'
  }
}
</script>

<style scoped>
.text-diff {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
  overflow: hidden;
  border-radius: var(--ui-radius-lg);
  background: var(--ui-surface);
  box-shadow: none;
}

.text-diff__summary {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: flex-end;
  gap: var(--ui-space-2);
  padding: var(--ui-space-2) var(--ui-space-3);
  border-bottom: 1px solid var(--ui-divider);
  background: var(--ui-surface-subtle);
}

.text-diff__count {
  padding-inline: var(--ui-space-2);
  border: 1px solid color-mix(in srgb, var(--diff-color) 30%, var(--ui-border));
  border-radius: var(--ui-radius-pill);
  font: 600 var(--ui-text-xs)/1.7 var(--ui-font-mono);
  font-variant-numeric: tabular-nums;
}

.text-diff :deep(.text-diff-content) {
  flex: 1;
  min-height: 0;
}

.diff-text {
  padding: var(--ui-space-3) var(--ui-space-4);
  font-family: var(--ui-font-mono);
  font-size: var(--ui-text-sm);
  line-height: 1.7;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.diff-added {
  --diff-color: var(--ui-success);
  background: var(--ui-success-soft);
}

.diff-removed {
  --diff-color: var(--ui-error);
  background: var(--ui-error-soft);
}

.diff-added, .diff-removed {
  color: color-mix(in srgb, var(--diff-color) 62%, var(--ui-text-1));
}

.text-fragment:is(.diff-added, .diff-removed) {
  padding: 1px 2px;
  border-radius: 3px;
  -webkit-box-decoration-break: clone;
  box-decoration-break: clone;
}

.text-fragment.diff-added {
  text-decoration: underline;
  text-underline-offset: 0.16em;
}

.text-fragment.diff-removed {
  text-decoration: line-through;
}

.diff-unchanged {
  color: var(--ui-text-2);
}

@media (max-width: 768px) {
  .diff-text {
    padding-inline: var(--ui-space-3);
    font-size: var(--ui-text-xs);
  }
}
</style>
