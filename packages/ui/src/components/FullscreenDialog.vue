<template>
  <NModal
    v-model:show="localVisible"
    preset="card"
    :title="title"
    :size="size"
    :segmented="{ content: true }"
    class="fullscreen-dialog-modal"
    style="width: 90vw; height: 90vh; max-width: 90vw; max-height: 90vh;"
    :mask-closable="true"
    transform-origin="center"
    content-style="height: 100%; display: flex; flex-direction: column; min-height: 0;"
  >
    <NFlex vertical class="fullscreen-dialog-content">
      <slot></slot>
    </NFlex>
  </NModal>
</template>

<script setup lang="ts">
import { computed, type PropType } from 'vue'

import { NFlex } from 'naive-ui'
import NModal from './common/AdaptiveModal.vue'

const props = defineProps({
  modelValue: {
    type: Boolean,
    required: true
  },
  title: {
    type: String,
    default: ''
  },
  size: {
    type: String as PropType<'small' | 'medium' | 'large' | 'huge'>,
    default: 'huge'
  }
})

const emit = defineEmits(['update:modelValue'])

// 双向绑定
const localVisible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})
</script>
<style scoped>
:global(.fullscreen-dialog-modal.n-card:not(.adaptive-modal-page) > .n-card-header),
:global(.fullscreen-dialog-modal.n-card:not(.adaptive-modal-page) > .n-card-content) {
  padding: var(--ui-space-4) var(--ui-space-6);
}

:global(.fullscreen-dialog-modal.n-card:not(.adaptive-modal-page) > .n-card-content) {
  box-sizing: border-box;
  border-top-color: var(--ui-divider);
}

.fullscreen-dialog-content {
  height: 100%;
  min-height: 0;
  overflow: auto;
}
</style>
