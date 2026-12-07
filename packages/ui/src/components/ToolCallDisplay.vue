<template>
  <div v-if="toolCalls && toolCalls.length > 0" class="tool-call-display">
    <NCollapse v-model:expanded-names="expandedNames">
      <NCollapseItem name="tool-calls">
        <template #header>
          <div class="tool-heading">
            <NIcon :size="16">
              <UiSettings />
            </NIcon>
            <NText class="ui-panel-title">{{ t('toolCall.title') }}</NText>
            <NTag :size="size" type="info" class="tool-badge">
              {{ t('toolCall.count', { count: toolCalls.length }) }}
            </NTag>
          </div>
        </template>

        <div class="tool-call-list">
          <NCard
            v-for="(toolCall, index) in toolCalls"
            :key="`tool-call-${index}`"
            class="tool-call-item"
            :size="cardSize"
          >
            <template #header>
              <div class="tool-heading">
                <NText strong class="tool-name">{{ toolCall.toolCall.function.name }}</NText>
                <NTag
                  :size="tagSize"
                  :type="getStatusTagType(toolCall.status)"
                  class="tool-badge"
                >
                  {{ t(`toolCall.status.${toolCall.status}`) }}
                </NTag>
              </div>
            </template>

            <!-- 工具参数 -->
            <div v-if="toolCall.toolCall.function.arguments" class="tool-section">
              <NText depth="3" :size="textSize" class="ui-section-label">
                {{ t('toolCall.arguments') }}
              </NText>
              <NCode
                :code="formatArguments(toolCall.toolCall.function.arguments)"
                language="json"
                :word-wrap="true"
                class="tool-payload ui-subtle-surface"
                :theme-overrides="payloadTheme"
              />
            </div>

            <!-- 工具结果 -->
            <div v-if="toolCall.result" class="tool-section">
              <NText depth="3" :size="textSize" class="ui-section-label">
                {{ t('toolCall.result') }}
              </NText>
              <NCode
                :code="formatResult(toolCall.result)"
                language="json"
                :word-wrap="true"
                class="tool-payload ui-subtle-surface"
                :theme-overrides="payloadTheme"
              />
            </div>

            <!-- 错误信息 -->
            <div v-if="toolCall.error" class="tool-section">
              <NText depth="3" :size="textSize" class="ui-section-label">
                {{ t('toolCall.error') }}
              </NText>
              <NAlert
                type="error"
                :size="size"
                class="tool-error"
              >
                {{ toolCall.error }}
              </NAlert>
            </div>
          </NCard>
        </div>
      </NCollapseItem>
    </NCollapse>
  </div>
</template>

<script setup lang="ts">
import { Settings as UiSettings } from '@lucide/vue'
import { computed, ref, watch } from 'vue'

import { useI18n } from 'vue-i18n'
import {
  NCollapse, NCollapseItem, NIcon, NText, NTag, NCard,
  NCode, NAlert
} from 'naive-ui'
import type { ToolCallResult } from '@prompt-optimizer/core'

const { t } = useI18n()

// JSON literals, strings, keys and numbers use the workspace text palette.
const payloadTheme = {
  textColor: 'var(--ui-text-1)',
  'hue-1': 'var(--ui-accent)',
  'hue-4': 'var(--ui-text-2)',
  'hue-6': 'var(--ui-accent)',
}

interface Props {
  /** 工具调用结果列表 */
  toolCalls?: ToolCallResult[]
  /** 组件尺寸 */
  size?: 'small' | 'medium' | 'large'
  /** 卡片尺寸 */
  cardSize?: 'small' | 'medium' | 'large'
  /** 默认是否展开 */
  defaultExpanded?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  size: 'small',
  cardSize: 'small',
  defaultExpanded: true
})

// 展开状态管理
const expandedNames = ref<string[]>([])


// 监听工具调用变化，自动展开
watch(() => props.toolCalls, (newToolCalls) => {
  if (newToolCalls && newToolCalls.length > 0 && props.defaultExpanded) {
    // 有新工具调用时自动展开
    if (!expandedNames.value.includes('tool-calls')) {
      expandedNames.value = ['tool-calls']
    }
  }
}, { immediate: true })

// 计算属性
const tagSize = computed(() => {
  const sizeMap = { small: 'small', medium: 'small', large: 'medium' } as const
  return sizeMap[props.size] || 'small'
})

const textSize = computed(() => {
  const sizeMap = { small: 'small', medium: 'medium', large: 'large' } as const
  return sizeMap[props.size] || 'small'
})

// 工具函数
const getStatusTagType = (status: string) => {
  switch (status) {
    case 'success':
      return 'success'
    case 'error':
      return 'error'
    case 'pending':
      return 'warning'
    default:
      return 'default'
  }
}

const formatArguments = (args: string | object) => {
  if (typeof args === 'string') {
    try {
      const parsed = JSON.parse(args)
      return JSON.stringify(parsed, null, 2)
    } catch {
      return args
    }
  }
  return JSON.stringify(args, null, 2)
}

const formatResult = (result: string | Record<string, unknown> | Array<unknown>) => {
  if (typeof result === 'string') {
    return result
  }
  return JSON.stringify(result, null, 2)
}
</script>

<style scoped>
.tool-call-display {
  margin-top: var(--ui-space-3);
}

.tool-call-list,
.tool-section {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
}

.tool-call-list {
  gap: var(--ui-space-3);
}

.tool-call-item {
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-md);
}

.tool-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--ui-space-2);
  color: var(--ui-text-2);
}

.tool-name {
  font: 600 var(--ui-text-sm) / 1.5 var(--ui-font-mono);
  color: var(--ui-text-1);
  overflow-wrap: anywhere;
}

.tool-badge {
  border-radius: var(--ui-radius-pill);
  color: var(--ui-text-1);
  font-variant-numeric: tabular-nums;
}

.tool-section {
  gap: var(--ui-space-1);
}

.tool-section + .tool-section {
  margin-top: var(--ui-space-3);
}

.tool-payload {
  display: block;
  padding: var(--ui-space-2) var(--ui-space-3);
  font: var(--ui-text-sm) / 1.6 var(--ui-font-mono);
  color: var(--ui-text-1);
}

.tool-error {
  overflow-wrap: anywhere;
  border-radius: var(--ui-radius-md);
}
</style>
