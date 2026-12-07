<template>
  <NButton
    v-bind="attrs"
    :aria-label="attrs['aria-label'] || text"
    :title="attrs.title || text"
    :type="buttonType"
    :size="buttonSize"
    :loading="loading"
    :loading-text="loadingText || t('common.loading')"
    :disabled="loading"
    @click="$emit('click')"
    class="action-button"
    :ghost="ghost"
    :round="round"
    :quaternary="quaternary"
  >
    <template v-if="$slots.icon || icon" #icon>
      <slot name="icon">
        <span v-if="icon" class="action-button-emoji">{{ icon }}</span>
      </slot>
    </template>
    <span class="action-button-label text-sm max-md:hidden">{{ text }}</span>
  </NButton>
</template>

<script setup lang="ts">
import { computed, useAttrs } from 'vue'

import { useI18n } from 'vue-i18n'
import { NButton } from 'naive-ui'

const { t } = useI18n()
defineOptions({
  inheritAttrs: false,
})
const attrs = useAttrs()

interface Props {
  icon?: string
  text: string
  loading?: boolean
  loadingText?: string
  type?: 'default' | 'tertiary' | 'primary' | 'success' | 'info' | 'warning' | 'error'
  size?: 'tiny' | 'small' | 'medium' | 'large'
  ghost?: boolean
  round?: boolean
  quaternary?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  type: 'default',
  size: 'medium',
  ghost: false,
  round: true,
  quaternary: false,
})

defineEmits<{
  (e: 'click'): void
}>()

const buttonType = computed(() => props.type)
const buttonSize = computed(() => props.size)
</script>

<style scoped>
.action-button {
  transition:
    background-color var(--ui-duration-fast) var(--ui-ease),
    color var(--ui-duration-fast) var(--ui-ease),
    opacity var(--ui-duration-fast) var(--ui-ease);
}

.action-button :deep(.n-icon-slot > svg) {
  max-width: 16px;
  max-height: 16px;
}

.action-button-emoji {
  font-size: var(--ui-text-lg);
}
</style>
