<template>
  <ThemedTooltip :label="disabledTooltip" :disabled="!disabledTooltip">
    <span
      class="focus-analyze-tooltip-trigger"
      :title="disabledTooltip || undefined"
    >
        <NButtonGroup
          class="focus-analyze-group"
          :class="{ 'focus-analyze-group--toolbar': isToolbarVariant }"
          :data-evaluation-type="type"
        >
          <ThemedTooltip v-if="isToolbarVariant" :label="mainTooltip" :disabled="!!disabledTooltip">
            <NButton
              v-bind="buttonPropsMerged"
              :disabled="isDisabled"
              :loading="loading"
              class="focus-analyze-main focus-analyze-main--toolbar"
              :aria-label="label"
              :title="mainTooltip"
              data-testid="focus-analyze-main"
              @click="handleEvaluate"
            >
              <template #icon>
                <slot v-if="$slots.icon" name="icon" />
                <AnalyzeActionIcon v-else />
              </template>
            </NButton>
          </ThemedTooltip>
          <NButton
            v-else
            v-bind="buttonPropsMerged"
            :disabled="isDisabled"
            :loading="loading"
            class="focus-analyze-main"
            :aria-label="label"
            :title="mainTooltip"
            data-testid="focus-analyze-main"
            @click="handleEvaluate"
          >
            <template v-if="$slots.icon" #icon>
              <slot name="icon" />
            </template>
            {{ label }}
          </NButton>

          <NPopover
            v-model:show="focusVisible"
            trigger="manual"
            placement="bottom-end"
            flip
            :disabled="isDisabled"
            :style="{ padding: '0' }"
            :content-style="{ padding: '0' }"
            @clickoutside="handleClickOutside"
          >
            <template #trigger>
              <NTooltip
                trigger="hover"
                :disabled="!!disabledTooltip"
                :theme-overrides="tooltipThemeOverrides"
                :overlay-style="tooltipOverlayStyle"
                :content-style="tooltipContentStyle"
              >
                <template #trigger>
                  <NButton
                    v-bind="buttonPropsMerged"
                    :disabled="isDisabled"
                    :loading="loading"
                    class="focus-analyze-trigger"
                    :aria-label="t('evaluation.focus')"
                    :title="t('evaluation.focusTooltip')"
                    data-testid="focus-analyze-trigger"
                    @click="handleOpenFocus"
                  >
                    <template #icon>
                      <NIcon :size="14" aria-hidden="true">
                        <Focus2 />
                      </NIcon>
                    </template>
                  </NButton>
                </template>
                {{ t('evaluation.focusTooltip') }}
              </NTooltip>
            </template>

            <NCard embedded size="small" :bordered="false" class="focus-popover-card">
              <template #header>
                <NSpace align="center" :size="8">
                  <span class="focus-title">{{ t('evaluation.focusTitle') }}</span>
                  <NTag size="small" round :bordered="false" type="default" class="optional-tag">
                    {{ t('evaluation.optional') }}
                  </NTag>
                </NSpace>
              </template>

              <NSpace vertical :size="10">
                <FeedbackEditor
                  v-model="focusDraft"
                  :show-actions="false"
                  :placeholder="t('evaluation.focusPlaceholder')"
                  :disabled="isDisabled"
                />

                <NText depth="3" class="focus-hint">{{ t('evaluation.focusHint') }}</NText>

                <NSpace justify="end" :size="8">
                  <NButton size="small" @click="handleCancel">
                    {{ t('common.cancel') }}
                  </NButton>
                  <NButton
                    size="small"
                    type="primary"
                    :loading="loading"
                    :disabled="isDisabled"
                    @click="handleStart"
                  >
                    {{ label }}
                  </NButton>
                </NSpace>
              </NSpace>
            </NCard>
          </NPopover>
        </NButtonGroup>
      </span>
  </ThemedTooltip>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NButtonGroup,
  NCard,
  NIcon,
  NPopover,
  NSpace,
  NTag,
  NText,
  NTooltip,
} from 'naive-ui'
import type { EvaluationType } from '@prompt-optimizer/core'
import { ScanSearch as Focus2 } from '@lucide/vue'
import FeedbackEditor from './FeedbackEditor.vue'
import AnalyzeActionIcon from './AnalyzeActionIcon.vue'
import ThemedTooltip from '../common/ThemedTooltip.vue'
import { useTooltipTheme } from '../../composables/ui/useTooltipTheme'

const props = withDefaults(
  defineProps<{
    type: EvaluationType
    label: string
    variant?: 'default' | 'toolbar'
    disabled?: boolean
    disabledReason?: string
    loading?: boolean
    /**
     * Pass-through style props for both buttons (e.g. secondary/quaternary/type/size).
     * Component-level disabled/loading will override.
     */
    buttonProps?: Record<string, unknown>
  }>(),
  {
    variant: 'default',
    disabled: false,
    disabledReason: '',
    loading: false,
    buttonProps: () => ({}),
  }
)

const emit = defineEmits<{
  (e: 'evaluate'): void
  (e: 'evaluate-with-feedback', payload: { type: EvaluationType; feedback: string }): void
}>()

const { t } = useI18n()
const {
  tooltipThemeOverrides,
  tooltipOverlayStyle,
  tooltipContentStyle,
} = useTooltipTheme()

const focusVisible = ref(false)
const focusDraft = ref('')

const isToolbarVariant = computed(() => props.variant === 'toolbar')
const isDisabled = computed(() => props.disabled || props.loading)
const loading = computed(() => !!props.loading)
const disabledTooltip = computed(() =>
  isDisabled.value ? (props.disabledReason || '').trim() : ''
)
const mainTooltip = computed(() => {
  if (props.type === 'prompt-only' || props.type === 'prompt-iterate') {
    return t('promptOptimizer.analyzeTooltip')
  }
  if (props.type === 'result') {
    return t('evaluation.evaluateTooltip')
  }
  return props.label
})

const buttonPropsMerged = computed(() => ({
  ...(props.buttonProps || {}),
}))

const closePopover = () => {
  focusVisible.value = false
  focusDraft.value = ''
}

const handleEvaluate = () => {
  if (isDisabled.value) return
  closePopover()
  emit('evaluate')
}

const handleOpenFocus = () => {
  if (isDisabled.value) return
  focusVisible.value = true
}

const handleClickOutside = () => {
  if (!focusVisible.value) return
  closePopover()
}

const handleCancel = () => {
  closePopover()
}

const handleStart = () => {
  if (isDisabled.value) return

  const trimmed = focusDraft.value.trim()
  closePopover()

  if (trimmed) {
    emit('evaluate-with-feedback', { type: props.type, feedback: trimmed })
    return
  }

  // Empty focus is allowed: fall back to the default smart evaluation.
  emit('evaluate')
}
</script>

<style scoped>
.focus-analyze-group {
  display: inline-flex;
  align-items: stretch;
  border-radius: 999px;
  transition:
    transform 0.16s ease,
    box-shadow 0.16s ease,
    filter 0.16s ease;
}

.focus-analyze-tooltip-trigger {
  display: inline-flex;
}

.focus-analyze-group:hover,
.focus-analyze-group:focus-within {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(15, 23, 42, 0.12);
}

.focus-analyze-group:active {
  transform: translateY(0);
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.1);
}

.focus-analyze-group--toolbar,
.focus-analyze-group--toolbar:hover,
.focus-analyze-group--toolbar:focus-within,
.focus-analyze-group--toolbar:active {
  transform: none;
  box-shadow: none;
}

.focus-analyze-group--toolbar {
  flex-shrink: 0;
}

.focus-analyze-group :deep(.n-button) {
  font-weight: 600;
}

.focus-analyze-main {
  min-width: 40px;
}

.focus-analyze-main--toolbar {
  min-width: auto;
}

.focus-analyze-trigger {
  min-width: 34px;
  padding: 0 8px;
}

.focus-analyze-group--toolbar .focus-analyze-trigger {
  min-width: auto;
  padding: 0;
}

.focus-analyze-group--toolbar :deep(.n-button) {
  font-weight: 500;
}

.focus-analyze-group--toolbar :deep(.n-button__icon) {
  margin: 0;
}

@media (min-width: 1024px) {
  .focus-analyze-group--toolbar :deep(.n-button) {
    width: 28px;
    height: 28px;
    padding: 0;
  }
}

.focus-analyze-main:focus-visible,
.focus-analyze-trigger:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 2px;
}

.focus-popover-card {
  width: min(360px, calc(100vw - 32px));
}

.focus-popover-card :deep(.n-card__header) {
  padding: 10px 12px 6px;
}

.focus-popover-card :deep(.n-card__content) {
  padding: 0 12px 12px;
}

.focus-title {
  font-weight: 600;
}

.optional-tag {
  opacity: 0.85;
}

.focus-hint {
  font-size: 12px;
}
</style>
