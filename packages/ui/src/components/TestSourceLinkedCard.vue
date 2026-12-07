<template>
  <NCard
    v-bind="$attrs"
    class="test-source-linked-card"
    :class="feedbackClass"
    :style="linkedStyle"
    :data-source-tone="sourceTone"
    :data-feedback-tone="feedbackTone || undefined"
  >
    <span
      v-if="showFeedback"
      :key="feedbackRenderKey"
      class="test-source-linked-card__pulse"
      :class="pulseClass"
      aria-hidden="true"
    />
    <slot />
  </NCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NCard, useThemeVars } from 'naive-ui'
import type { TestPanelVersionSourceTone } from '../utils/testPanelVersion'

defineOptions({
  inheritAttrs: false,
})

type FeedbackTone = 'change' | 'error'

const props = defineProps<{
  feedbackKey?: number
  feedbackTone?: FeedbackTone | null
  sourceTone?: TestPanelVersionSourceTone
}>()

const themeVars = useThemeVars()

const linkedColor = computed(() => {
  switch (props.sourceTone) {
    case 'workspace':
      return themeVars.value.primaryColor
    case 'previous':
      return themeVars.value.warningColor
    case 'version':
      return themeVars.value.infoColor
    case 'original':
    default:
      return themeVars.value.textColor3
  }
})

const linkedStyle = computed(() => ({
  '--test-source-linked-color': linkedColor.value,
}))

const feedbackClass = computed(() => ({
  'test-source-linked-card--feedback-change':
    props.feedbackTone === 'change' && !!props.feedbackKey,
  'test-source-linked-card--feedback-error':
    props.feedbackTone === 'error' && !!props.feedbackKey,
}))

const pulseClass = computed(() => ({
  'test-source-linked-card__pulse--change':
    props.feedbackTone === 'change' && !!props.feedbackKey,
  'test-source-linked-card__pulse--error':
    props.feedbackTone === 'error' && !!props.feedbackKey,
}))

const showFeedback = computed(() => !!props.feedbackKey && !!props.feedbackTone)

const feedbackRenderKey = computed(() =>
  `${props.sourceTone || 'original'}:${props.feedbackTone || 'idle'}:${props.feedbackKey || 0}`,
)
</script>

<style scoped>
.test-source-linked-card.n-card {
  position: relative;
  border-radius: var(--ui-radius-lg);
  box-shadow: var(--ui-shadow-panel);
}

.test-source-linked-card.n-card--bordered {
  border: 1px solid var(--ui-border);
}

.test-source-linked-card__pulse {
  position: absolute;
  inset: 0;
  z-index: 1;
  pointer-events: none;
  border-radius: var(--ui-radius-lg);
  opacity: 0;
  background: color-mix(in srgb, var(--test-source-linked-color) 10%, transparent);
  box-shadow: inset 0 0 0 1px var(--test-source-linked-color);
}

.test-source-linked-card__pulse--change,
.test-source-linked-card__pulse--error {
  animation: test-source-linked-pulse 880ms var(--ui-ease);
}

.test-source-linked-card__pulse--error {
  --test-source-linked-color: var(--ui-error);
  background: var(--ui-error-soft);
}

@keyframes test-source-linked-pulse {
  from,
  to {
    opacity: 0;
  }
  22% {
    opacity: 0.85;
  }
}

@media (prefers-reduced-motion: reduce) {
  .test-source-linked-card__pulse--change,
  .test-source-linked-card__pulse--error {
    animation-duration: 360ms;
  }
}
</style>
