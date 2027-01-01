<template>
  <div class="model-row-wrap" :class="{ 'model-row-wrap--expanded': expanded }">
    <div class="model-row" :data-testid="`model-row-${modality}-${entry.modelId}`">
      <div class="model-row-left">
        <NSwitch
          size="small"
          :value="entry.enabled"
          @update:value="(val) => emit('update', { enabled: val })"
        />
        <div class="model-row-identity">
          <div class="model-row-title-line">
            <span class="model-row-id" :title="entry.modelId">{{ entry.modelId }}</span>
            <NTag v-if="showDefaultControl && isDefault" size="tiny" type="primary" :bordered="false">
              {{ t('modelManager.providerModels.defaultTag') }}
            </NTag>
          </div>
          <div v-if="capabilityBadges.length > 0" class="model-row-caps">
            <NTag
              v-for="badge in capabilityBadges"
              :key="badge.label"
              size="tiny"
              :type="badge.type"
              :bordered="false"
            >
              {{ badge.label }}
            </NTag>
          </div>
        </div>
      </div>

      <div class="model-row-right">
        <template v-if="probeResult">
          <AppPreviewImage
            v-if="modality === 'image' && probeResult.ok && previewSrc"
            :src="previewSrc"
            width="28"
            height="28"
            object-fit="cover"
            class="model-test-thumb"
            :preview-disabled="false"
            :alt="t('image.connection.testImagePreview')"
          />
          <NTag
            size="tiny"
            :type="probeResult.ok ? 'success' : 'error'"
            :bordered="false"
            class="model-probe-pill"
            :title="probeResult.error"
          >
            <template v-if="probeResult.ok">
              {{ probeResult.latencyMs }}ms
              <template v-if="modality === 'image' && probeResult.testType">
                · {{ t(probeResult.testType === 'image2image' ? 'image.connection.functionTestImageToImage' : 'image.connection.functionTestTextToImage') }}
              </template>
            </template>
            <template v-else>
              {{ shortProbeError }}
            </template>
          </NTag>
        </template>

        <NButton
          v-if="showDefaultControl && !isDefault"
          size="tiny"
          quaternary
          @click="emit('setDefault')"
        >
          {{ t('modelManager.providerModels.setDefault') }}
        </NButton>

        <NButton
          size="tiny"
          quaternary
          :loading="probing"
          :disabled="probeDisabled"
          :data-testid="`probe-model-${modality}-${entry.modelId}`"
          @click="emit('probe')"
        >
          {{ t('modelManager.providerModels.testModelAction') }}
        </NButton>

        <NButton
          v-if="canConfigureAdvanced"
          size="tiny"
          :secondary="expanded || overrideCount > 0"
          :quaternary="!expanded && overrideCount === 0"
          :data-testid="`params-model-${modality}-${entry.modelId}`"
          @click="toggleExpanded"
        >
          <template #icon><SlidersHorizontal :size="12" /></template>
          {{ t('modelManager.providerModels.paramsAction') }}
          <span v-if="overrideCount > 0" class="params-count">({{ overrideCount }})</span>
        </NButton>

        <NButton
          v-if="!isSubscription"
          size="tiny"
          quaternary
          class="model-row-delete-btn"
          @click="emit('remove')"
        >
          <template #icon><Trash2 :size="12" /></template>
        </NButton>
      </div>
    </div>

    <div
      v-if="expanded && canConfigureAdvanced"
      ref="advancedPanelRef"
      class="model-row-advanced"
      :data-testid="`advanced-panel-${modality}-${entry.modelId}`"
    >
      <template v-if="modality === 'video'">
        <div class="video-wire-row">
          <label class="video-wire-label">{{ t('video.wireModel') }}</label>
          <NInput
            size="small"
            :value="entry.customModel || ''"
            :placeholder="entry.modelId"
            @update:value="(val) => emit('update', { customModel: val.trim() || undefined })"
          />
        </div>
      </template>

      <template v-else>
        <div v-if="outputFormatDefinition" class="image-output-format-row">
          <label class="video-wire-label">{{ t('image.params.outputFormat.label') }}</label>
          <NSelect
            size="small"
            clearable
            :value="outputFormat"
            :options="outputFormatOptions"
            :placeholder="t('localParameters.default')"
            @update:value="updateOutputFormat"
          />
        </div>

        <ModelAdvancedSection
          variant="panel"
          :allow-custom="!isSubscription"
          :mode="modality"
          :provider-type="adapterId"
          :parameter-definitions="visibleParameterDefinitions"
          :param-overrides="visibleParamOverrides"
          @update:param-overrides="updateVisibleParamOverrides"
        />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { SlidersHorizontal, Trash2 } from '@lucide/vue'
import { NButton, NInput, NSelect, NSwitch, NTag } from 'naive-ui'
import type {
  EnabledModelEntry,
  ImageParameterDefinition,
  ModalityProbeStatus,
  ModelModality,
  ParameterDefinition,
} from '@prompt-optimizer/core'
import ModelAdvancedSection from '../ModelAdvancedSection.vue'
import AppPreviewImage from '../media/AppPreviewImage.vue'
import { getI18nErrorMessage } from '../../utils/error'

export interface ModelRowProbeResult extends ModalityProbeStatus {
  testType?: 'text2image' | 'image2image'
}

export interface ModelCapabilityBadge {
  label: string
  type: 'default' | 'success' | 'info' | 'warning' | 'primary'
}

const props = defineProps<{
  modality: ModelModality
  adapterId: string
  entry: EnabledModelEntry
  isDefault: boolean
  showDefaultControl: boolean
  isSubscription: boolean
  probing: boolean
  probeDisabled?: boolean
  probeResult?: ModelRowProbeResult
  capabilityBadges: ModelCapabilityBadge[]
  parameterDefinitions: readonly (ParameterDefinition | ImageParameterDefinition)[]
}>()

const emit = defineEmits<{
  (e: 'update', patch: Partial<EnabledModelEntry>): void
  (e: 'setDefault'): void
  (e: 'remove'): void
  (e: 'probe'): void
}>()

const { t } = useI18n()
const expanded = ref(false)
const advancedPanelRef = ref<HTMLElement | null>(null)

async function toggleExpanded() {
  expanded.value = !expanded.value
  if (expanded.value) {
    await nextTick()
    advancedPanelRef.value?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' })
  }
}

const canConfigureAdvanced = computed(() => {
  if (props.modality === 'video') return true
  if (props.isSubscription) return props.parameterDefinitions.length > 0
  return true
})

const overrideCount = computed(() => {
  if (props.modality === 'video') return props.entry.customModel ? 1 : 0
  return Object.keys(props.entry.paramOverrides ?? {}).length
})

const previewSrc = computed(() => {
  const img = props.probeResult?.imagePreview?.images?.[0]
  if (!img) return ''
  if (img.url) return img.url
  if (!img.b64) return ''
  if (img.b64.startsWith('data:')) return img.b64
  return `data:${img.mimeType || 'image/png'};base64,${img.b64}`
})

const shortProbeError = computed(() => {
  if (!props.probeResult || props.probeResult.ok) return ''
  const raw = props.probeResult.error || props.probeResult.errorCode || t('common.error')
  const translated = getI18nErrorMessage({ message: raw, code: props.probeResult.errorCode }, raw)
  return translated.length > 28 ? `${translated.slice(0, 28)}…` : translated
})

// OpenAI image GIF output_format special handling (parity with ImageModelEditModal)
const outputFormatDefinition = computed(() => {
  if (props.modality !== 'image' || props.adapterId !== 'openai') return undefined
  return props.parameterDefinitions.find(
    (def) => def.name === 'output_format' && Array.isArray(def.allowedValues) && def.allowedValues.includes('gif'),
  ) as ImageParameterDefinition | undefined
})

const outputFormat = computed(() => {
  const val = props.entry.paramOverrides?.output_format
  return typeof val === 'string' && val ? val : null
})

const outputFormatOptions = computed(() =>
  (outputFormatDefinition.value?.allowedValues ?? []).map((val, idx) => ({
    value: String(val),
    label: outputFormatDefinition.value?.allowedValueLabelKeys?.[idx]
      ? t(outputFormatDefinition.value.allowedValueLabelKeys[idx])
      : String(val).toUpperCase(),
  })),
)

function isAdvancedParamVisible(name: string): boolean {
  if (!outputFormatDefinition.value) return true
  if (name === 'output_format') return false
  if (outputFormat.value !== 'gif' && (name === 'frame_count' || name === 'frame_duration_ms')) {
    return false
  }
  return true
}

const visibleParameterDefinitions = computed(() =>
  props.parameterDefinitions.filter((def) => isAdvancedParamVisible(def.name)),
)

const visibleParamOverrides = computed(() =>
  Object.fromEntries(
    Object.entries(props.entry.paramOverrides ?? {}).filter(([name]) => isAdvancedParamVisible(name)),
  ),
)

function updateVisibleParamOverrides(nextVisible: Record<string, unknown>) {
  const hidden = Object.fromEntries(
    Object.entries(props.entry.paramOverrides ?? {}).filter(([name]) => !isAdvancedParamVisible(name)),
  )
  const merged = { ...hidden, ...nextVisible }
  emit('update', {
    paramOverrides: Object.keys(merged).length > 0 ? merged : undefined,
  })
}

function updateOutputFormat(val: string | null) {
  const next = { ...(props.entry.paramOverrides ?? {}) }
  if (val === null) delete next.output_format
  else next.output_format = val
  emit('update', {
    paramOverrides: Object.keys(next).length > 0 ? next : undefined,
  })
}
</script>

<style scoped>
.model-row-wrap {
  border-bottom: 1px solid var(--ui-divider);
  transition: background-color 150ms var(--ui-ease);
}
.model-row-wrap:first-child {
  border-top-left-radius: var(--ui-radius-md);
  border-top-right-radius: var(--ui-radius-md);
}
.model-row-wrap:last-child {
  border-bottom: none;
  border-bottom-left-radius: var(--ui-radius-md);
  border-bottom-right-radius: var(--ui-radius-md);
}
.model-row-wrap--expanded {
  background: var(--ui-surface-subtle);
}
.model-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 10px;
  min-height: 44px;
  flex-wrap: wrap;
}
.model-row:hover {
  background: var(--ui-surface-hover);
}
.model-row-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1 1 200px;
  min-width: 0;
}
.model-row-identity {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.model-row-title-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.model-row-id {
  font-size: 13px;
  font-weight: 500;
  font-family: var(--ui-font-mono);
  color: var(--ui-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.model-row-caps {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}
.model-row-right {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  flex-shrink: 0;
}
.model-test-thumb {
  border-radius: var(--ui-radius-xs);
  border: 1px solid var(--ui-border);
  overflow: hidden;
  flex-shrink: 0;
}
.model-probe-pill {
  max-width: 190px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.params-count {
  margin-left: 2px;
  font-variant-numeric: tabular-nums;
}
.model-row-delete-btn {
  color: var(--ui-text-3);
}
.model-row-delete-btn:hover,
.model-row-delete-btn:focus-visible {
  color: #d03050;
  background: rgba(208, 48, 80, 0.1);
}
:global(html.dark) .model-row-delete-btn:hover,
:global(html.theme-dark) .model-row-delete-btn:hover,
:global([data-theme='dark']) .model-row-delete-btn:hover {
  color: #e88080;
  background: rgba(232, 128, 128, 0.14);
}
.model-row-advanced {
  padding: 12px 16px 14px;
  border-top: 1px solid var(--ui-divider);
  background: var(--ui-surface-subtle);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.model-row-wrap:last-child .model-row-advanced {
  border-bottom-left-radius: var(--ui-radius-md);
  border-bottom-right-radius: var(--ui-radius-md);
}
.video-wire-row,
.image-output-format-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.video-wire-row :deep(.n-input),
.image-output-format-row :deep(.n-select) {
  max-width: 320px;
}
.video-wire-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--ui-text-2);
  flex-shrink: 0;
  min-width: 96px;
}
@media (max-width: 640px) {
  .model-row-advanced {
    padding: 10px 12px 12px;
  }
  .video-wire-row,
  .image-output-format-row {
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
  }
  .video-wire-row :deep(.n-input),
  .image-output-format-row :deep(.n-select) {
    max-width: none;
  }
}
</style>
