<template>
  <OutputDisplayCore
    ref="coreDisplayRef"
    v-bind="$attrs"
    :content="content"
    :output-record="outputRecord"
    :fit-content="fitContent"
    :show-toolbar="showToolbar"
    :originalContent="originalContent"
    :reasoning="reasoning"
    :mode="mode"
    :initial-view-mode="initialViewMode"
    :reasoningMode="reasoningMode"
    :enabledActions="enabledActions"
    :height="height"
    :placeholder="placeholder"
    :loading="loading"
    :streaming="streaming"
    :enable-stop="enableStop"
    :token-usage="tokenUsage"
    :show-token-usage="showTokenUsage"
    :preview-suspended="isShowingFullscreen"
    :compareService="compareService"
    :test-id="testId"
    :style="fitContent ? { height: 'auto', maxHeight: 'none', overflow: 'visible' } : { height: '100%', maxHeight: '100%', flex: 1, minHeight: 0, overflow: 'hidden' }"
    @update:content="emit('update:content', $event)"
    @update:reasoning="emit('update:reasoning', $event)"
    @copy="handleCopy"
    @fullscreen="handleFullscreen"
    @edit-start="emit('edit-start')"
    @edit-end="emit('edit-end')"
    @reasoning-toggle="emit('reasoning-toggle', $event)"
    @view-change="emit('view-change', $event)"
    @save-favorite="emit('save-favorite', $event)"
  >
    <template #toolbar-right-extra>
      <slot name="toolbar-right-extra"></slot>
    </template>
  </OutputDisplayCore>
  <OutputDisplayFullscreen
    v-model="isShowingFullscreen"
    :content="content"
    :output-record="outputRecord"
    :originalContent="originalContent"
    :reasoning="reasoning"
    :title="title"
    :mode="mode"
    :reasoningMode="reasoningMode"
    :enabledActions="enabledActions"
    :streaming="streaming"
    :enable-stop="enableStop"
    :loading="loading"
    :placeholder="placeholder"
    :initial-view-mode="fullscreenViewMode"
    @update:content="emit('update:content', $event)"
    @copy="handleCopy"
  />
</template>

<script setup lang="ts">
import { computed, ref, inject, type Ref } from 'vue'

import OutputDisplayCore from './OutputDisplayCore.vue';
import OutputDisplayFullscreen from './OutputDisplayFullscreen.vue';
import type { LLMTokenUsage } from '@prompt-optimizer/core';
import type { AppServices } from '../types/services';
import type { OutputRecord } from '../utils/output-document'

defineOptions({
  inheritAttrs: false,
});

type ActionName = 'fullscreen' | 'diff' | 'copy' | 'edit' | 'reasoning' | 'favorite'

// Props
interface Props {
  fitContent?: boolean
  showToolbar?: boolean
  content?: string
  outputRecord?: OutputRecord
  originalContent?: string
  reasoning?: string
  title?: string // title is used by fullscreen wrapper, but keep it here for compatibility
  mode: 'readonly' | 'editable'
  initialViewMode?: 'render' | 'source'
  reasoningMode?: 'show' | 'hide' | 'auto'
  enableCopy?: boolean // Mapped to enabledActions
  enableFullscreen?: boolean // Mapped to enabledActions
  enableEdit?: boolean // Mapped to enabledActions
  enableDiff?: boolean // Mapped to enabledActions
  enableFavorite?: boolean // Mapped to enabledActions
  height?: string | number
  placeholder?: string
  loading?: boolean
  enableStop?: boolean
  streaming?: boolean
  tokenUsage?: LLMTokenUsage | null
  showTokenUsage?: boolean

  /** 透传给 OutputDisplayCore 的 data-testid（挂在根节点） */
  testId?: string
}

const props = withDefaults(defineProps<Props>(), {
    showToolbar: true,
    enableStop: true,
    enableCopy: true,
    enableFullscreen: true,
    enableEdit: true,
    enableDiff: true,
    enableFavorite: true,
    tokenUsage: null,
    showTokenUsage: true,
    testId: undefined,
});

// Emits
const emit = defineEmits<{
  'update:content': [content: string]
  'update:reasoning': [reasoning: string]
  'copy': [content: string, type: 'content' | 'reasoning' | 'all']
  'fullscreen': []
  'edit-start': []
  'edit-end': []
  'reasoning-toggle': [expanded: boolean]
  'view-change': [mode: 'base' | 'diff']
  'reasoning-auto-hide': []
  'save-favorite': [data: { content: string; originalContent?: string }]
}>()

const isShowingFullscreen = ref(false);
const fullscreenViewMode = ref<'render' | 'source' | 'diff'>('render')

const testId = computed(() => props.testId || undefined)

// 注入服务并获取 CompareService
const services = inject<Ref<AppServices | null>>('services');
if (!services) {
  throw new Error('[OutputDisplay] Services were not injected correctly. Make sure App provides the services instance.');
}

const compareService = computed(() => {
  const servicesValue = services.value;
  if (!servicesValue) {
    throw new Error('[OutputDisplay] Services are not initialized. Make sure the application has started correctly.');
  }

  const service = servicesValue.compareService;
  if (!service) {
    throw new Error('[OutputDisplay] CompareService is not initialized. Make sure the service is configured correctly.');
  }

  return service;
});

const enabledActions = computed(() => {
    const actions: ActionName[] = ['reasoning'];
    if (props.enableFullscreen) actions.push('fullscreen');
    if (props.enableDiff) actions.push('diff');
    if (props.enableCopy) actions.push('copy');
    if (props.enableEdit) actions.push('edit');
    if (props.enableFavorite) actions.push('favorite');
    return actions;
})

const handleCopy = (content: string, type: 'content' | 'reasoning' | 'all') => {
  emit('copy', content, type);
}

const handleFullscreen = () => {
  fullscreenViewMode.value = coreDisplayRef.value?.getViewMode() ?? 'render'
  isShowingFullscreen.value = true;
  emit('fullscreen');
}

const coreDisplayRef = ref<InstanceType<typeof OutputDisplayCore> | null>(null);

const forceRefreshContent = () => {
  if (coreDisplayRef.value) {
    coreDisplayRef.value.forceRefreshContent();
  }
}

const forceExitEditing = () => {
  if (coreDisplayRef.value) {
    coreDisplayRef.value.forceExitEditing();
  }
}

defineExpose({ forceRefreshContent, forceExitEditing });

</script>
