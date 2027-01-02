<template>
  <div
    class="video-drop-surface"
    :class="{ 'video-drop-surface--active': externalDragOver, 'video-drop-surface--disabled': busy }"
    data-testid="video-reverse-dropzone"
    @dragenter="onDragEnter"
    @dragover="onDragOver"
    @dragleave="onDragLeave"
    @drop="onDrop"
  >
    <input
      ref="picker"
      type="file"
      accept="video/*"
      hidden
      data-testid="video-reverse-file"
      @change="selectFile"
    />

    <button
      v-if="!file"
      type="button"
      class="video-drop-empty"
      :disabled="busy"
      data-testid="video-reverse-choose"
      @click="triggerPicker"
    >
      <Upload class="video-drop-empty__icon" :size="24" aria-hidden="true" />
      <span class="video-drop-empty__title">
        {{ compact ? t('video.reverse.dropTextCompact') : t('video.reverse.dropText') }}
      </span>
      <span class="video-drop-empty__hint">{{ t('video.reverse.formatsHint') }}</span>
    </button>

    <div v-else class="video-file-card" data-testid="video-reverse-preview-card">
      <div v-if="previewUrl" class="video-file-card__player-wrap">
        <video
          ref="videoRef"
          :key="previewUrl"
          :src="previewUrl"
          controls
          playsinline
          preload="metadata"
          class="video-file-card__player"
          :class="{ 'video-file-card__player--compact': compact }"
          @loadedmetadata="emit('loaded-metadata', $event)"
        />
      </div>

      <div class="video-file-card__meta">
        <div class="video-file-card__info">
          <Film class="video-file-card__icon" :size="15" aria-hidden="true" />
          <NText strong class="video-filename" :title="file.name">{{ file.name }}</NText>
          <NText depth="3" class="video-file-card__stats">{{ fileStats }}</NText>
        </div>
        <div class="video-file-card__actions">
          <NButton text size="tiny" type="primary" :disabled="busy" data-testid="video-reverse-replace" @click="triggerPicker">
            {{ t('video.reverse.replaceFile') }}
          </NButton>
          <NButton
            quaternary
            circle
            size="tiny"
            :disabled="busy"
            :aria-label="t('video.reverse.removeFile')"
            :title="t('video.reverse.removeFile')"
            data-testid="video-reverse-remove"
            @click="emit('clear-file')"
          >
            <template #icon><X :size="14" /></template>
          </NButton>
        </div>
      </div>

      <div v-if="canTrimClip" class="video-clip-range" data-testid="video-reverse-trim">
        <div class="video-clip-range__header">
          <div class="video-clip-range__meta">
            <NText depth="2" class="video-clip-range__label">{{ t('video.reverse.clipLabel') }}</NText>
            <NText depth="3" class="video-clip-range__summary" data-testid="video-reverse-trim-summary">
              {{ clipSummaryText }}
            </NText>
          </div>
          <NButton
            v-if="isTrimmed"
            text
            size="tiny"
            type="primary"
            :disabled="busy"
            data-testid="video-reverse-trim-reset"
            @click="emit('reset-clip')"
          >
            {{ t('video.reverse.resetClip') }}
          </NButton>
        </div>

        <NSlider
          :value="sliderRange"
          range
          :min="0"
          :max="sliderMax"
          :step="0.5"
          :tooltip="false"
          :disabled="busy"
          data-testid="video-reverse-trim-slider"
          @update:value="emit('update-clip', $event)"
        />
      </div>
    </div>

    <div v-if="externalDragOver" class="video-drop-overlay" role="status">
      <Upload :size="22" aria-hidden="true" />
      <span>{{ t('video.reverse.dropActive') }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { NButton, NSlider, NText } from 'naive-ui'
import { Film, Upload, X } from '@lucide/vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{
  file: File | null
  previewUrl: string
  fileStats: string
  busy: boolean
  compact: boolean
  canTrimClip: boolean
  isTrimmed: boolean
  sliderRange: [number, number]
  sliderMax: number
  clipSummaryText: string
}>()

const emit = defineEmits<{
  'select-file': [file: File]
  'clear-file': []
  'loaded-metadata': [event: Event]
  'reset-clip': []
  'update-clip': [value: number | number[]]
}>()

const { t } = useI18n()
const picker = ref<HTMLInputElement | null>(null)
const videoRef = ref<HTMLVideoElement | null>(null)
const dragDepth = ref(0)

const externalDragOver = computed(() => dragDepth.value > 0 && !props.busy)

defineExpose({
  seekTo: (seconds: number) => {
    try {
      if (videoRef.value) videoRef.value.currentTime = seconds
    } catch { /* Ignore media seek errors in non-media test environments. */ }
  },
  resetDrag: () => { dragDepth.value = 0 },
})

function triggerPicker() {
  if (props.busy) return
  picker.value?.click()
}

function selectFile(event: Event) {
  const input = event.target as HTMLInputElement
  const picked = input.files?.[0] ?? null
  input.value = ''
  if (picked) emit('select-file', picked)
}

function hasDraggedFiles(event: DragEvent): boolean {
  const transfer = event.dataTransfer
  if (!transfer) return false
  if (transfer.files && transfer.files.length > 0) return true
  return Array.from(transfer.types || []).includes('Files')
}

function onDragEnter(event: DragEvent) {
  if (!hasDraggedFiles(event)) return
  event.preventDefault()
  dragDepth.value += 1
}

function onDragOver(event: DragEvent) {
  if (!hasDraggedFiles(event)) return
  event.preventDefault()
  if (event.dataTransfer) {
    event.dataTransfer.dropEffect = props.busy ? 'none' : 'copy'
  }
}

function onDragLeave(event: DragEvent) {
  if (!hasDraggedFiles(event)) return
  dragDepth.value = Math.max(0, dragDepth.value - 1)
}

function onDrop(event: DragEvent) {
  if (!hasDraggedFiles(event)) return
  event.preventDefault()
  dragDepth.value = 0
  if (props.busy) return
  const dropped = event.dataTransfer?.files?.[0] ?? null
  if (dropped) emit('select-file', dropped)
}
</script>

<style scoped>
.video-drop-surface {
  position: relative;
  border-radius: var(--ui-radius-lg);
}

.video-drop-empty {
  width: 100%;
  min-height: 148px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 20px 16px;
  border: 1px dashed var(--ui-border-strong);
  border-radius: inherit;
  background: var(--ui-surface-subtle);
  color: var(--ui-text-2);
  cursor: pointer;
  appearance: none;
  font: inherit;
  text-align: center;
  transition: border-color var(--ui-duration-fast), background-color var(--ui-duration-fast);
}

.video-drop-empty:hover:not(:disabled) {
  border-color: var(--ui-accent);
  background: var(--ui-accent-soft);
}

.video-drop-empty:focus-visible {
  outline: 2px solid var(--ui-accent);
  outline-offset: 2px;
}

.video-drop-empty:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}

.video-drop-empty__icon {
  box-sizing: content-box;
  padding: var(--ui-space-2);
  border-radius: var(--ui-radius-pill);
  background: var(--ui-accent-soft);
  color: var(--ui-accent);
}

.video-drop-empty__title {
  font-size: var(--ui-text-base);
  font-weight: 600;
  color: var(--ui-text-1);
}

.video-drop-empty__hint {
  font-size: var(--ui-text-xs);
  line-height: 1.45;
  color: var(--ui-text-2);
}

.video-file-card {
  display: flex;
  flex-direction: column;
  gap: var(--ui-space-2);
  padding: var(--ui-space-2);
  border: 1px solid var(--ui-border);
  border-radius: inherit;
  background: var(--ui-surface);
}

.video-file-card__player-wrap {
  width: 100%;
  border-radius: var(--ui-radius-sm);
  overflow: hidden;
  background: #000;
}

.video-file-card__player {
  display: block;
  width: 100%;
  max-height: 210px;
  object-fit: contain;
}

.video-file-card__player--compact {
  max-height: 160px;
}

.video-file-card__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
}

.video-file-card__info {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1;
}

.video-file-card__icon {
  flex: none;
  color: var(--ui-text-2);
}

.video-filename {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: var(--ui-text-sm);
  color: var(--ui-text-1);
}

.video-file-card__stats {
  flex: none;
  font-size: var(--ui-text-xs);
  color: var(--ui-text-2);
  font-variant-numeric: tabular-nums;
}

.video-file-card__actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: none;
}

.video-clip-range {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--ui-divider);
}

.video-clip-range__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.video-clip-range__meta {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}

.video-clip-range__label {
  font-size: 12px;
  font-weight: 500;
}

.video-clip-range__summary {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.video-drop-overlay {
  position: absolute;
  inset: 0;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 1px dashed var(--ui-accent);
  border-radius: inherit;
  background: linear-gradient(var(--ui-accent-soft), var(--ui-accent-soft)), var(--ui-surface);
  color: var(--ui-primary-fg);
  font-size: 14px;
  font-weight: 500;
  pointer-events: none;
}
</style>
