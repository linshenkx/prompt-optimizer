<template>
  <NRadioGroup data-testid="optimization-mode-selector"
    :value="modelValue"
    @update:value="updateOptimizationMode"
    size="small"
    class="optimization-mode-selector nav-mode-selector"
  >
    <template v-if="functionMode !== 'pro'">
      <NRadioButton
        data-testid="sub-mode-user"
        value="user"
        :title="userHelp"
        @click="handleModeClick('user')"
      >
        {{ userLabel }}
      </NRadioButton>
      <NRadioButton
        v-if="!hideSystemOption"
        data-testid="sub-mode-system"
        value="system"
        :title="systemHelp"
        @click="handleModeClick('system')"
      >
        {{ systemLabel }}
      </NRadioButton>
    </template>
    <template v-else>
      <NRadioButton
        data-testid="sub-mode-variable"
        value="variable"
        :title="userHelp"
        @click="handleModeClick('variable')"
      >
        {{ userLabel }}
      </NRadioButton>
      <NRadioButton
        v-if="!hideSystemOption"
        data-testid="sub-mode-multi"
        value="multi"
        :title="systemHelp"
        @click="handleModeClick('multi')"
      >
        {{ systemLabel }}
      </NRadioButton>
    </template>
  </NRadioGroup>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NRadioGroup, NRadioButton } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import type { BasicSubMode, ProSubMode } from '@prompt-optimizer/core'
import type { FunctionMode } from '../composables/mode'

const { t } = useI18n()

type SubMode = BasicSubMode | ProSubMode

interface Props {
  modelValue: SubMode
  /** Hide the system prompt option when it is unavailable. */
  hideSystemOption?: boolean
  /** The active function mode determines the labels. */
  functionMode?: FunctionMode
  allowReselect?: boolean
}

interface Emits {
  (e: 'update:modelValue', value: SubMode): void
  (e: 'change', value: SubMode): void
}

const props = withDefaults(defineProps<Props>(), {
  hideSystemOption: false,
  functionMode: 'basic',
  allowReselect: false,
})
const emit = defineEmits<Emits>()

const systemLabel = computed(() => {
  return props.functionMode === 'pro'
    ? t('contextMode.optimizationMode.message')
    : t('promptOptimizer.systemPrompt')
})

const userLabel = computed(() => {
  return props.functionMode === 'pro'
    ? t('contextMode.optimizationMode.variable')
    : t('promptOptimizer.userPrompt')
})

const systemHelp = computed(() => {
  return props.functionMode === 'pro'
    ? t('contextMode.system.tooltip')
    : t('promptOptimizer.systemPromptHelp')
})

const userHelp = computed(() => {
  return props.functionMode === 'pro'
    ? t('contextMode.user.tooltip')
    : t('promptOptimizer.userPromptHelp')
})

const updateOptimizationMode = (mode: SubMode) => {
  emit('update:modelValue', mode)
  emit('change', mode)
}

const handleModeClick = (mode: SubMode) => {
  if (props.allowReselect && props.modelValue === mode) {
    emit('change', mode)
  }
}
</script>

<style scoped>
@media (max-width: 640px) {
  .optimization-mode-selector {
    width: 100%;
  }

  .optimization-mode-selector :deep(.n-radio-button) {
    flex: 1;
  }
}
</style>
