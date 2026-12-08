<template>
  <FullscreenDialog v-model="internalVisible" :title="title || t('common.content')" size="medium">
    <NFlex vertical :wrap="false" class="output-fullscreen-layout" style="flex: 1; min-height: 0; overflow: hidden;">
      <NFlex vertical :wrap="false" style="flex: 1; min-height: 0; overflow: hidden;">
        <OutputDisplayCore
            v-if="internalVisible"
            ref="coreDisplayRef"
            :initial-view-mode="initialViewMode"
            expand-preview
            test-id="output-fullscreen"
            :content="internalContent"
            :output-record="outputRecord"
            :originalContent="originalContent"
            :reasoning="reasoning"
            :mode="mode"
            :reasoningMode="reasoningMode"
            :enabledActions="coreEnabledActions"
            height="100%"
            :placeholder="placeholder"
            :loading="loading"
            :streaming="streaming"
            :enable-stop="enableStop"
            :compareService="compareService"
            @update:content="handleContentUpdate"
            @copy="handleCopy"
        />
      </NFlex>

      <NDivider v-if="$slots['extra-content']" style="margin: 12px 0 8px;" />

      <NScrollbar
        v-if="$slots['extra-content']"
        style="flex: 0 0 auto; max-height: 42%;"
      >
        <slot name="extra-content" />
      </NScrollbar>
    </NFlex>
  </FullscreenDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch, inject, nextTick, type Ref } from 'vue'

import { useI18n } from 'vue-i18n'
import { NDivider, NFlex, NScrollbar } from 'naive-ui'
import FullscreenDialog from './FullscreenDialog.vue'
import OutputDisplayCore from './OutputDisplayCore.vue'
import type { AppServices } from '../types/services';
import type { OutputRecord } from '../utils/output-document'

const { t } = useI18n()

// Props
interface Props {
  modelValue: boolean
  initialViewMode?: 'render' | 'source' | 'diff'
  content?: string
  outputRecord?: OutputRecord
  originalContent?: string
  reasoning?: string
  title?: string
  mode: 'readonly' | 'editable'
  reasoningMode?: 'show' | 'hide' | 'auto'
  enabledActions?: ('fullscreen' | 'diff' | 'copy' | 'edit' | 'reasoning' | 'favorite')[]
  enableStop?: boolean
  streaming?: boolean
  loading?: boolean
  placeholder?: string
}
const props = withDefaults(defineProps<Props>(), {
  enableStop: true,
  content: '',
  originalContent: '',
  reasoning: '',
  title: '',
  mode: 'readonly',
  reasoningMode: 'auto',
  enabledActions: () => ['diff', 'copy', 'edit', 'reasoning', 'favorite'],
  placeholder: ''
})

// Emits
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  'update:content': [content: string]
  'copy': [content: string, type: 'content' | 'reasoning' | 'all']
}>()


// 注入服务并获取 CompareService
const services = inject<Ref<AppServices | null>>('services');
if (!services) {
  throw new Error('[OutputDisplayFullscreen] Services were not injected correctly. Make sure App provides the services instance.');
}

const compareService = computed(() => {
  const servicesValue = services.value;
  if (!servicesValue) {
    throw new Error('[OutputDisplayFullscreen] Services are not initialized. Make sure the application has started correctly.');
  }

  const service = servicesValue.compareService;
  if (!service) {
    throw new Error('[OutputDisplayFullscreen] CompareService is not initialized. Make sure the service is configured correctly.');
  }

  return service;
});

// Internal state
const coreDisplayRef = ref<InstanceType<typeof OutputDisplayCore> | null>(null)
const internalVisible = computed({
  get: () => props.modelValue,
  set: (val) => emit('update:modelValue', val)
})

const coreEnabledActions = computed(() => {
  // 全屏界面只需移除 fullscreen（避免递归全屏）
  // diff 功能保留：当有 originalContent 时，OutputDisplayCore 会显示对比按钮
  return props.enabledActions?.filter(action => action !== 'fullscreen')
})

const internalContent = ref(props.content)
// const isFullscreenReasoningExpanded = ref(true)  // 保留用于未来扩展

watch(() => props.content, (newVal) => {
  internalContent.value = newVal
})

// Sync back changes when dialog closes
watch(internalVisible, (newVal) => {
  if (newVal) {
    // Dialog is opening, decide the initial state of the reasoning panel.
    const hasMainContent = !!props.content;
    // Main content is loading if streaming has started AND there's some content already.
    const isMainContentLoading = props.loading || (props.streaming && hasMainContent);

    const shouldReasoningBeExpanded = !(hasMainContent || isMainContentLoading);

    nextTick(() => {
      coreDisplayRef.value?.resetReasoningState(shouldReasoningBeExpanded)
    })
  } else {
    // Dialog is closing
    if (props.content !== internalContent.value) {
      emit('update:content', internalContent.value || '')
    }
  }
})

// Methods
const handleContentUpdate = (newContent: string) => {
    internalContent.value = newContent
}

const handleCopy = (content: string, type: 'content' | 'reasoning' | 'all') => {
  emit('copy', content, type)
}

</script>

<style scoped>
.output-fullscreen-layout :deep(.markdown-content) {
  max-width: min(86ch, 100%);
  margin-inline: auto;
  padding-inline: clamp(16px, 4vw, 48px);
}
</style>
