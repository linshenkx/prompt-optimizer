<template>
  <div class="reference-model-switch" :data-testid="`${testId}-model`">
    <NText depth="3" class="model-label" :title="label">
      {{ label
        ? t('functionModel.currentModel', { model: label })
        : t(kind === 'image' ? 'functionModel.imageRecognitionModel' : 'functionModel.videoUnderstandingModel') }}
    </NText>
    <NButton text size="tiny" type="primary" :disabled="disabled" :data-testid="`${testId}-change-model`" @click="openSettings">
      {{ t(key ? 'functionModel.changeModel' : 'model.select.configure') }}
    </NButton>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, onScopeDispose, ref, watch, type Ref } from 'vue'
import { defaultWindow, useEventListener } from '@vueuse/core'
import { NButton, NText } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { decodeTextModelSelection } from '@prompt-optimizer/core'
import { useFunctionModelManager } from '../../composables/model/useFunctionModelManager'
import { useToast } from '../../composables/ui/useToast'
import { getI18nErrorMessage } from '../../utils/error'
import type { AppServices } from '../../types/services'

const props = withDefaults(defineProps<{
  kind: 'image' | 'video'
  testId: string
  disabled: boolean
  autoPrompt?: boolean
}>(), {
  autoPrompt: true,
})
const emit = defineEmits<{ change: [] }>()
const { t } = useI18n()
const toast = useToast()
const services = inject<Ref<AppServices | null>>('services', ref(null))
const models = useFunctionModelManager(services)
const key = computed(() =>
  props.kind === 'image'
    ? (models.effectiveImageRecognitionModel?.value ?? '')
    : (models.effectiveVideoUnderstandingModel?.value ?? ''),
)
const revision = ref(0)
const label = ref('')

// Check once inside the open picker. Dismissing settings without a selection leaves the picker usable.
let promptOnOpen = true
function openSettings() {
  promptOnOpen = false
  emit('change')
}
onScopeDispose(() => { promptOnOpen = false })
onMounted(async () => {
  try {
    await models.initialize()
    if (props.autoPrompt && promptOnOpen && !key.value && !props.disabled) {
      toast.info(t(props.kind === 'image' ? 'functionModel.noImageRecognitionModel' : 'functionModel.noVideoUnderstandingModel'))
      openSettings()
    }
  } catch (cause) {
    if (props.autoPrompt && promptOnOpen) toast.error(getI18nErrorMessage(cause))
  }
})

// Editing the connection can change its display name or default model without changing its key.
const handleModelRefresh = async () => {
  try {
    await models.refresh()
  } catch { /* Keep the last selection if settings could not be reloaded. */ }
  revision.value++
}
useEventListener(defaultWindow, 'image-workspace-refresh-text-models', handleModelRefresh)
useEventListener(defaultWindow, 'video-workspace-refresh-models', handleModelRefresh)

watch([key, revision], async ([selection], _, onCleanup) => {
  const decoded = decodeTextModelSelection(selection)
  label.value = decoded ? `${decoded.configId} · ${decoded.modelId}` : selection
  if (!selection) return
  let current = true
  onCleanup(() => { current = false })
  try {
    const config = await services.value?.modelManager?.getModel(selection)
    if (!current || !config) return
    const id = decoded?.modelId || config.modelMeta?.id || config.modelId
    const name = config.name || config.id
    label.value = id && name && name !== id ? `${name} · ${id}` : (id || name || selection)
  } catch { /* The selected identity is still visible if metadata is unavailable. */ }
}, { immediate: true })
</script>

<style scoped>
.reference-model-switch { display: inline-flex; align-items: center; gap: 6px; min-width: 0; max-width: 100%; font-size: 12px; }
.model-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
</style>
