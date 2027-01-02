<template>
  <span v-if="presentation === 'summary'" class="arena-video-summary" data-testid="arena-video-params-summary">
    {{ summaryText }}
  </span>
  <div v-else class="arena-video-params" data-testid="arena-video-params-panel">
    <div v-if="canSwitchInputMode" class="arena-video-input-mode">
      <span class="ui-section-label">{{ t('video.imageMode') }}</span>
      <NSelect
        size="small"
        :value="currentInputMode"
        :options="inputModeOptions"
        :disabled="disabled"
        @update:value="setInputMode"
      />
    </div>
    <VideoParamControl
      v-for="def in resolved.definitions"
      :key="def.key"
      :definition="def"
      :value="resolved.params[def.key]"
      :disabled="disabled"
      :test-id="'arena-video-param-' + def.key"
      @change="val => setParam(def.key, val)"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NSelect } from 'naive-ui'
import {
  resolveVideoModelSpec,
  resolveVideoParams,
  type VideoModelSummary,
  type VideoParamValue,
} from '@prompt-optimizer/core'
import { extractVideoParamOverrides, resolveArenaVideoInputPlan } from '../../stores/session/useArenaVideoRunner'
import { useVideoSettings } from '../video-mode/useVideoSettings'
import VideoParamControl from '../video-mode/VideoParamControl.vue'

const props = withDefaults(defineProps<{
  config: VideoModelSummary
  imageCount: number
  modelValue: Record<string, unknown>
  presentation?: 'panel' | 'summary'
  disabled?: boolean
}>(), {
  presentation: 'panel',
  disabled: false,
})

const emit = defineEmits<{
  'update:modelValue': [value: Record<string, unknown>]
}>()

const { t } = useI18n()
const { paramLabel } = useVideoSettings()

const spec = computed(() => resolveVideoModelSpec(props.config.providerId, props.config.modelId))

const canSwitchInputMode = computed(() => {
  if (!spec.value || props.imageCount <= 0) return false
  const caps = spec.value.capabilities
  const canFrames = caps.firstFrame && (props.imageCount === 1 || (props.imageCount === 2 && caps.firstLastFrame))
  const canRefs = caps.maxReferenceImages >= props.imageCount
  return canFrames && canRefs
})

const currentInputMode = computed<'frames' | 'references'>(() =>
  props.modelValue.__inputMode === 'references' ? 'references' : 'frames',
)

const inputModeOptions = computed(() => [
  { value: 'frames', label: t('video.frameMode') },
  { value: 'references', label: t('video.referenceMode') },
])

const resolved = computed(() => {
  if (!spec.value) return { definitions: [], params: {} }
  const preferred = canSwitchInputMode.value ? currentInputMode.value : undefined
  const plan = resolveArenaVideoInputPlan(spec.value, props.imageCount, preferred)
  const mode = plan?.mode ?? 'text2video'
  const images = (plan?.roles ?? []).map(role => ({ role }))
  return resolveVideoParams(spec.value, extractVideoParamOverrides(props.modelValue), { mode, images })
})

const summaryText = computed(() => {
  const parts: string[] = []
  for (const def of resolved.value.definitions) {
    const val = resolved.value.params[def.key]
    if (val === undefined) continue
    if (def.key === 'audio' && val === false) continue
    if (def.key === 'promptOptimizer' && val === false) continue
    parts.push(paramLabel(def.key, val))
  }
  return parts.join(' · ')
})

function setParam(key: string, value: VideoParamValue) {
  emit('update:modelValue', { ...props.modelValue, [key]: value })
}

function setInputMode(mode: 'frames' | 'references') {
  emit('update:modelValue', { ...props.modelValue, __inputMode: mode })
}
</script>

<style scoped>
.arena-video-summary {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.arena-video-params {
  display: grid;
  gap: var(--ui-space-2);
}
.arena-video-input-mode {
  display: grid;
  gap: var(--ui-space-1);
}
</style>
