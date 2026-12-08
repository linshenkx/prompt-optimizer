<template>
  <NCard
    size="small"
    :title="title"
    :segmented="segmented"
    :content-style="collapsible && collapsed ? { padding: 0 } : undefined"
    class="favorite-surface-section"
    :class="[
      `favorite-surface-section--${variant}`,
      {
        'favorite-surface-section--changed': changed,
        'favorite-surface-section--flush': flush,
      },
    ]"
  >
    <template v-if="$slots.headerExtra || collapsible" #header-extra>
      <div class="favorite-surface-section__extra" :class="{ 'favorite-surface-section__extra--collapsible': collapsible }">
        <slot name="headerExtra" />
        <NButton
          v-if="collapsible"
          quaternary
          circle
          size="small"
          :aria-expanded="!collapsed"
          :aria-label="title"
          @click="collapsed = !collapsed"
        >
          <template #icon>
            <NIcon :size="16"><ChevronDown v-if="collapsed" /><ChevronUp v-else /></NIcon>
          </template>
        </NButton>
      </div>
    </template>

    <div :style="{ display: collapsible && collapsed ? 'none' : 'contents' }"><slot /></div>
  </NCard>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { NButton, NCard, NIcon } from 'naive-ui'
import { ChevronDown, ChevronUp } from '@lucide/vue'

const props = withDefaults(defineProps<{
  title?: string
  changed?: boolean
  variant?: 'default' | 'identity' | 'media' | 'content'
  flush?: boolean
  /** Presentation only: content stays mounted so folding preserves editor drafts. */
  collapsible?: boolean
}>(), {
  title: undefined,
  changed: false,
  variant: 'default',
  flush: false,
  collapsible: false,
})

const collapsed = ref(true)
const segmented = computed(() => (props.title ? { content: true } : false))
</script>

<style scoped>
.favorite-surface-section {
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-lg);
  background: var(--ui-surface);
  box-shadow: none;
}

.favorite-surface-section--changed {
  border-color: var(--ui-accent-border);
}

.favorite-surface-section > :deep(.n-card-header) {
  min-height: 40px;
  padding: var(--ui-space-2) var(--ui-space-3);
  background: var(--ui-surface-subtle);
  color: var(--ui-text-1);
  font-size: var(--ui-text-base);
}

.favorite-surface-section > :deep(.n-card-content) {
  padding: var(--ui-space-3);
  border-color: var(--ui-divider);
}

.favorite-surface-section--flush > :deep(.n-card-content) {
  padding: 0;
}
.favorite-surface-section__extra {
  display: contents;
}
.favorite-surface-section__extra--collapsible {
  display: flex;
  align-items: center;
  gap: var(--ui-space-2);
}
</style>
