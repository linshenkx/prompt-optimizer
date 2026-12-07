<template>
  <NRadioGroup data-testid="function-mode-selector"
    :value="modelValue"
    @update:value="updateFunctionMode"
    size="small"
    class="function-mode-selector nav-mode-selector"
  >
    <NRadioButton
      data-testid="function-mode-basic"
      value="basic"
      :title="t('nav.modeTooltips.basic')"
      @click="handleModeClick('basic')"
    >
      {{ t('nav.basicMode') }}
    </NRadioButton>
    <NRadioButton
      data-testid="function-mode-pro"
      value="pro"
      :title="t('nav.modeTooltips.context')"
      @click="handleModeClick('pro')"
    >
      {{ t('nav.contextMode') }}
    </NRadioButton>
    <NRadioButton
      data-testid="function-mode-image"
      value="image"
      :title="t('nav.modeTooltips.image')"
      @click="handleModeClick('image')"
    >
      {{ t('nav.imageMode') }}
    </NRadioButton>
    <NRadioButton
      data-testid="function-mode-video"
      value="video"
      :title="t('nav.modeTooltips.video')"
      @click="handleModeClick('video')"
    >
      {{ t('nav.videoMode') }}
    </NRadioButton>
    <NRadioButton
      data-testid="function-mode-arena"
      value="arena"
      :title="t('nav.modeTooltips.arena')"
      @click="handleModeClick('arena')"
    >
      {{ t('arena.title') }}
    </NRadioButton>
  </NRadioGroup>
</template>

<script setup lang="ts">
import { NRadioGroup, NRadioButton } from 'naive-ui'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

interface Props {
  modelValue: 'basic' | 'pro' | 'image' | 'video' | 'arena'
  allowReselect?: boolean
}

interface Emits {
  (e: 'update:modelValue', value: 'basic' | 'pro' | 'image' | 'video' | 'arena'): void
  (e: 'change', value: 'basic' | 'pro' | 'image' | 'video' | 'arena'): void
}

const props = withDefaults(defineProps<Props>(), {
  allowReselect: false,
})
const emit = defineEmits<Emits>()

const updateFunctionMode = (mode: 'basic' | 'pro' | 'image' | 'video' | 'arena') => {
  emit('update:modelValue', mode)
  emit('change', mode)
}

const handleModeClick = (mode: 'basic' | 'pro' | 'image' | 'video' | 'arena') => {
  if (props.allowReselect && props.modelValue === mode) {
    emit('change', mode)
  }
}
</script>

<style scoped>
@media (max-width: 640px) {
  .function-mode-selector {
    width: 100%;
  }

  .function-mode-selector :deep(.n-radio-button) {
    flex: 1;
  }
}
</style>
