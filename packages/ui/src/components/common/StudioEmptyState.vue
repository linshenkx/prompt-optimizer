<template>
  <div
    class="studio-empty-state"
    :class="{
      'studio-empty-state--compact': compact,
      'studio-empty-state--canvas': surface === 'canvas',
    }"
  >
    <div v-if="icon || $slots.icon" class="studio-empty-state__icon" aria-hidden="true">
      <slot name="icon">
        <component :is="icon" :size="compact ? 18 : 20" :stroke-width="1.75" />
      </slot>
    </div>
    <div v-if="title" class="studio-empty-state__title">{{ title }}</div>
    <p v-if="description" class="studio-empty-state__description">{{ description }}</p>
    <div v-if="$slots.extra || $slots.default" class="studio-empty-state__actions">
      <slot name="extra"><slot /></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'

withDefaults(
  defineProps<{
    icon?: Component
    title?: string
    description?: string
    compact?: boolean
    surface?: 'default' | 'canvas'
  }>(),
  {
    icon: undefined,
    title: '',
    description: '',
    compact: false,
    surface: 'default',
  },
)
</script>

<style scoped>
.studio-empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  width: 100%;
  height: 100%;
  min-height: 140px;
  padding: var(--ui-space-6) var(--ui-space-4);
  gap: var(--ui-space-2);
  box-sizing: border-box;
}

.studio-empty-state--compact {
  min-height: 112px;
  padding: var(--ui-space-4) var(--ui-space-3);
  gap: 6px;
}

.studio-empty-state--canvas {
  background-image: radial-gradient(var(--ui-border) 1px, transparent 1px);
  background-size: 16px 16px;
}

.studio-empty-state__icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: var(--ui-radius-lg);
  background: var(--ui-accent-soft);
  border: 1px solid var(--ui-accent-border);
  color: var(--ui-accent);
  margin-bottom: var(--ui-space-1);
  flex-shrink: 0;
}

.studio-empty-state--compact .studio-empty-state__icon {
  width: 34px;
  height: 34px;
  border-radius: var(--ui-radius-md);
}

.studio-empty-state__title {
  font-size: var(--ui-text-base);
  font-weight: 600;
  line-height: 1.4;
  color: var(--ui-text-1);
  max-width: 300px;
  text-wrap: balance;
}

.studio-empty-state--compact .studio-empty-state__title {
  font-size: var(--ui-text-sm);
}

.studio-empty-state__description {
  margin: 0;
  font-size: var(--ui-text-sm);
  line-height: 1.55;
  color: var(--ui-text-3);
  max-width: 320px;
  text-wrap: balance;
}

.studio-empty-state--compact .studio-empty-state__description {
  font-size: var(--ui-text-xs);
  max-width: 260px;
}

.studio-empty-state__actions {
  margin-top: var(--ui-space-2);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: var(--ui-space-2);
}
</style>
