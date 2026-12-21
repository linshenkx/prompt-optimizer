<template>
  <div>
    <NSpace vertical :size="8">
      <!-- 标题和控制区域 -->
      <NFlex v-if="showHeader" :justify="showLabel ? 'space-between' : 'end'" align="center" :wrap="false">
        <div v-if="showLabel" class="test-input-section__heading">
          <span class="test-input-section__label ui-panel-title">
            {{ label }}
          </span>
          <span v-if="isCollapsed && collapsedSummary" class="test-input-section__summary" :title="modelValue">
            {{ collapsedSummary }}
          </span>
        </div>
        <div
          v-if="$slots['header-actions'] || enableFullscreen || collapsible"
          class="test-input-section__header-actions"
        >
          <slot name="header-actions" />
          <NButton
            v-if="enableFullscreen"
            quaternary
            size="small"
            @click="openFullscreen"
            :title="t('common.expand')"
          >
            <template #icon>
              <NIcon :size="16">
                <UiMaximize2 />
              </NIcon>
            </template>
          </NButton>
          <NButton
            v-if="collapsible"
            quaternary
            size="small"
            data-testid="test-input-collapse-toggle"
            :aria-expanded="!isCollapsed"
            :aria-label="isCollapsed ? t('common.expand') : t('common.collapse')"
            :title="isCollapsed ? t('common.expand') : t('common.collapse')"
            @click="isCollapsed = !isCollapsed"
          >
            <template #icon>
              <NIcon :size="16">
                <UiChevronDown v-if="isCollapsed" />
                <UiChevronUp v-else />
              </NIcon>
            </template>
          </NButton>
        </div>
      </NFlex>

      <!-- 输入与帮助区域（折叠时隐藏，同时保留组件挂载） -->
      <div v-show="!isCollapsed" class="test-input-section__body">
        <NInput
          :value="modelValue"
          @update:value="$emit('update:modelValue', $event)"
          type="textarea"
          :placeholder="placeholder"
          :disabled="disabled"
          :autosize="autosizeConfig"
          clearable
          show-count
          :size="size"
          :data-testid="props.testId"
          :input-props="{ 'aria-label': label }"
        />

        <!-- 帮助文本 -->
        <NText v-if="helpText" :depth="3" class="test-input-section__help">
          {{ helpText }}
        </NText>
      </div>
      <slot name="footer" :open-fullscreen="openFullscreen" />
    </NSpace>

    <!-- 全屏弹窗 -->
    <FullscreenDialog v-if="enableFullscreen" v-model="isFullscreen" :title="label">
      <NInput
        v-model:value="fullscreenValue"
        type="textarea"
        :placeholder="placeholder"
        :autosize="false"
        style="height: 100%; min-height: 0;"
        clearable
        show-count
      />
    </FullscreenDialog>
  </div>
</template>

<script setup lang="ts">
import { ChevronDown as UiChevronDown, ChevronUp as UiChevronUp, Maximize2 as UiMaximize2 } from '@lucide/vue'
import { computed, ref, watch } from 'vue'

import { useI18n } from 'vue-i18n'
import { NSpace, NFlex, NText, NButton, NIcon, NInput } from 'naive-ui'
import { useFullscreen } from '../composables/ui/useFullscreen'
import FullscreenDialog from './FullscreenDialog.vue'

const { t } = useI18n()

interface Props {
  modelValue: string
  label: string
  showLabel?: boolean
  showHeader?: boolean
  placeholder?: string
  helpText?: string
  disabled?: boolean
  size?: 'small' | 'medium' | 'large'
  mode?: 'compact' | 'normal'
  enableFullscreen?: boolean
  collapsible?: boolean
  minRows?: number
  maxRows?: number

  /** E2E: stable selector for the textarea input */
  testId?: string
}

const props = withDefaults(defineProps<Props>(), {
  placeholder: '',
  showLabel: true,
  showHeader: true,
  helpText: '',
  disabled: false,
  size: 'medium',
  mode: 'normal',
  enableFullscreen: true,
  collapsible: false,
  minRows: 3,
  maxRows: 8,
  testId: undefined
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const isCollapsed = ref(false)
watch(() => props.collapsible, (allowed) => {
  if (!allowed) isCollapsed.value = false
})
const collapsedSummary = computed(() => props.modelValue.replace(/\s+/g, ' ').trim())

// autosize 配置
const autosizeConfig = computed(() => {
  const baseConfig = {
    minRows: props.mode === 'compact' ? Math.max(2, props.minRows - 1) : props.minRows,
    maxRows: props.mode === 'compact' ? Math.max(4, props.maxRows - 2) : props.maxRows
  }
  
  return baseConfig
})

// 全屏功能
const { isFullscreen, fullscreenValue, openFullscreen } = useFullscreen(
  computed(() => props.modelValue),
  (value) => emit('update:modelValue', value)
)
</script>

<style scoped>
.test-input-section__heading {
  display: flex;
  align-items: baseline;
  gap: var(--ui-space-2);
  min-width: 0;
  flex: 1;
}

.test-input-section__label {
  flex-shrink: 0;
}

.test-input-section__summary {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ui-text-3);
  font-size: var(--ui-text-xs);
}

.test-input-section__body {
  display: flex;
  flex-direction: column;
  gap: var(--ui-space-2);
}

.test-input-section__help {
  font-size: var(--ui-text-xs);
}

.test-input-section__header-actions {
  display: inline-flex;
  min-width: 0;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
}
</style>
