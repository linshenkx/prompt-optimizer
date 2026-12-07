<template>
  <div
    ref="splitRootRef"
    class="workspace-split-shell compact-workspace-pane"
    :class="splitClass"
    :style="{ gridTemplateColumns: compact ? 'minmax(0, 1fr)' : `${mainSplitLeftPct}% 12px 1fr` }"
  >
    <div
      v-show="!compact || mobileRegion === 'optimize'"
      class="split-pane compact-optimize-region"
      :class="leftPaneClass"
    >
      <slot name="left" />
    </div>

    <div
      v-if="!compact"
      class="split-divider"
      role="separator"
      tabindex="0"
      aria-orientation="vertical"
      :aria-label="resolvedDividerAriaLabel"
      :aria-valuemin="25"
      :aria-valuemax="50"
      :aria-valuenow="mainSplitLeftPct"
      @pointerdown="onSplitPointerDown"
      @keydown="onSplitKeydown"
    />

    <div
      v-show="!compact || mobileRegion === 'test'"
      ref="rightPaneRef"
      class="split-pane compact-test-region"
      :class="rightPaneClass"
    >
      <slot name="right" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useWorkspaceSplit } from '../../composables/ui/useWorkspaceSplit'

const props = withDefaults(
  defineProps<{
    compact?: boolean
    mobileRegion?: 'optimize' | 'test'
    leftPct?: number
    splitClass?: string
    leftPaneClass?: string
    rightPaneClass?: string
    dividerAriaLabel?: string
  }>(),
  {
    compact: false,
    mobileRegion: 'optimize',
    leftPct: 50,
  },
)

const emit = defineEmits<{
  'update:leftPct': [percent: number]
}>()

const { t } = useI18n()
const resolvedDividerAriaLabel = computed(() => props.dividerAriaLabel || t('workspace.regions'))

const splitRootRef = ref<HTMLElement | null>(null)
const rightPaneRef = ref<HTMLElement | null>(null)

const { mainSplitLeftPct, onSplitPointerDown, onSplitKeydown } = useWorkspaceSplit({
  root: splitRootRef,
  getPercent: () => props.leftPct,
  setPercent: (percent) => emit('update:leftPct', percent),
})

defineExpose({
  splitRootRef,
  rightPaneRef,
})
</script>

<style scoped>
.workspace-split-shell {
  display: grid;
  width: 100%;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.split-pane {
  min-width: 0;
  height: 100%;
  min-height: 0;
  overflow: hidden;
}

.split-divider {
  cursor: col-resize;
  display: grid;
  justify-items: center;
  margin: 6px 0;
}

.split-divider::before {
  content: '';
  width: 3px;
  border-radius: var(--ui-radius-pill);
  background-color: var(--ui-border);
  transition: background-color var(--ui-duration-fast) var(--ui-ease);
}

.split-divider:hover::before {
  background-color: var(--ui-border-strong);
}

.split-divider:active::before,
.split-divider:focus-visible::before {
  background-color: var(--ui-accent);
}
</style>
