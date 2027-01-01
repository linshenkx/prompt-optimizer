<template>
  <ReferenceActionButton
    :label="t('video.reverse.action')" :description="t('video.reverse.hint')"
    :disabled="disabled || !services"
    data-testid="video-reverse-open" @click="openModal"
  >
    <template #icon><Clapperboard /></template>
  </ReferenceActionButton>

  <AdaptiveModal
    :show="show"
    preset="card"
    presentation="picker"
    :title="t('video.reverse.title')"
    :style="{ width: 'min(540px, 94vw)' }"
    :bordered="false"
    closable
    :mask-closable="!busy"
    close-on-esc
    @update:show="visible => { if (!visible) close() }"
  >
    <NSpace vertical :size="14">
      <template v-if="!pendingResult">
        <NText depth="2" class="video-reverse-hint">{{ t('video.reverse.hint') }}</NText>

        <div class="video-reverse-toolbar">
          <NRadioGroup v-model:value="sourceKind" size="small" :disabled="busy" :aria-label="t('video.reverse.title')">
            <NRadioButton value="file" data-testid="video-reverse-file-mode">{{ t('video.reverse.file') }}</NRadioButton>
            <NRadioButton value="url" data-testid="video-reverse-url-mode">{{ t('video.reverse.url') }}</NRadioButton>
          </NRadioGroup>

          <ReferenceModelSwitch
            v-if="show"
            :kind="activeModelKind"
            :auto-prompt="false"
            test-id="video-reverse"
            :disabled="busy"
            @change="handleConfigureModel"
          />
        </div>

        <div class="video-reverse-mode">
          <div class="video-reverse-mode__row">
            <NText depth="2" class="video-reverse-mode__label">{{ t('video.reverse.modeLabel') }}</NText>
            <NRadioGroup
              :value="effectiveAnalysisMode"
              size="small"
              :disabled="busy"
              :aria-label="t('video.reverse.modeLabel')"
              data-testid="video-reverse-analysis-mode"
              @update:value="setAnalysisMode"
            >
              <NRadioButton value="native" data-testid="video-reverse-native-mode">
                {{ t('video.reverse.modeNative') }}
              </NRadioButton>
              <NRadioButton value="frames" data-testid="video-reverse-frames-mode">
                {{ t('video.reverse.modeFrames') }}
              </NRadioButton>
            </NRadioGroup>
          </div>
          <NText depth="3" class="video-reverse-mode__hint" data-testid="video-reverse-mode-hint">
            {{ modeHintText }}
          </NText>
        </div>

        <NInput
          v-if="sourceKind === 'url'"
          ref="urlInput"
          v-model:value="url"
          clearable
          placeholder="https://…"
          :disabled="busy"
          :input-props="{ inputmode: 'url', 'aria-label': t('video.reverse.url') }"
          data-testid="video-reverse-url"
          @keydown.enter.prevent="onUrlEnter"
        />

        <VideoReverseFileCard
          v-else
          ref="fileCardRef"
          :file="file"
          :preview-url="previewUrl"
          :file-stats="fileStats"
          :busy="busy"
          :compact="compact"
          :can-trim-clip="canTrimClip"
          :is-trimmed="isTrimmed"
          :slider-range="sliderRange"
          :slider-max="sliderMax"
          :clip-summary-text="clipSummaryText"
          @select-file="setSelectedFile"
          @clear-file="clearFile"
          @loaded-metadata="onLoadedMetadata"
          @reset-clip="resetClipRange"
          @update-clip="onClipRangeUpdate"
        />

        <div class="video-reverse-field" data-testid="video-reverse-subject-field">
          <div class="video-reverse-mode__row">
            <NText depth="2" class="video-reverse-mode__label">{{ t('video.reverse.subjectBriefLabel') }}</NText>
            <NButton
              v-if="canFillCurrentBrief"
              text
              size="tiny"
              type="primary"
              :disabled="busy"
              data-testid="video-reverse-use-current-brief"
              @click="fillCurrentBrief"
            >
              {{ t('video.reverse.useCurrentBrief') }}
            </NButton>
          </div>
          <NInput
            v-model:value="subjectBrief"
            type="textarea"
            clearable
            :autosize="{ minRows: 2, maxRows: 4 }"
            :disabled="busy"
            :placeholder="t('video.reverse.subjectBriefPlaceholder')"
            data-testid="video-reverse-subject-brief"
          />
        </div>

        <NCheckbox v-model:checked="extractVariables" :disabled="busy" data-testid="video-reverse-extract-vars">
          {{ t('video.reverse.extractVariables') }}
        </NCheckbox>

        <NAlert v-if="isLargeFile" type="warning" :show-icon="false" data-testid="video-reverse-size-warning">
          {{ t('video.reverse.largeFileHint') }}
        </NAlert>

        <div v-if="busy" class="video-reverse-status" role="status" data-testid="video-reverse-analyzing">
          <NSpin size="small" />
          <NText depth="2">{{ busyStatusText }}</NText>
        </div>
      </template>

      <div v-else class="video-reverse-result" data-testid="video-reverse-result-preview">
        <NText strong>
          {{ pendingBriefChanged ? t('video.reverse.changed') : t('video.reverse.recipeReady') }}
        </NText>
        <NInput
          v-model:value="pendingResult"
          type="textarea"
          :autosize="{ minRows: 3, maxRows: 8 }"
          data-testid="video-reverse-result-text"
        />
        <div v-if="pendingVariableKeys.length > 0" class="video-reverse-vars" data-testid="video-reverse-result-vars">
          <NText depth="2" class="video-reverse-mode__label">{{ t('video.reverse.extractedVarsTitle') }}</NText>
          <div v-for="varName in pendingVariableKeys" :key="varName" class="video-reverse-var-row">
            <code class="video-reverse-var-row__name">{{ formatToken(varName) }}</code>
            <NInput
              size="small"
              :value="pendingDefaults[varName]"
              :placeholder="t('video.reverse.defaultValuePlaceholder')"
              :data-testid="`video-reverse-var-default-${varName}`"
              @update:value="val => pendingDefaults[varName] = val"
            />
          </div>
        </div>
      </div>

      <NAlert v-if="error" type="error" role="alert" data-testid="video-reverse-error">{{ error }}</NAlert>
    </NSpace>

    <template #action>
      <NSpace justify="end">
        <NButton data-testid="video-reverse-cancel" @click="close">{{ t('common.cancel') }}</NButton>
        <NButton
          v-if="pendingResult"
          type="primary"
          data-testid="video-reverse-apply"
          @click="apply(pendingResult, pendingDefaults)"
        >
          {{ t('video.reverse.apply') }}
        </NButton>
        <NButton
          v-else
          type="primary"
          :loading="busy"
          :disabled="!canGenerate"
          data-testid="video-reverse-generate"
          @click="generate"
        >
          {{ t('video.reverse.generate') }}
        </NButton>
      </NSpace>
    </template>
  </AdaptiveModal>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue'
import { defaultWindow, useEventListener } from '@vueuse/core'
import { NAlert, NButton, NCheckbox, NInput, NRadioButton, NRadioGroup, NSpace, NSpin, NText } from 'naive-ui'
import { Clapperboard } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import {
  createImageUnderstandingService,
  ElectronImageUnderstandingServiceProxy,
  isRunningInElectron,
  TemplateProcessor,
  type IImageUnderstandingService,
} from '@prompt-optimizer/core'
import { useFunctionModelManager } from '../../composables/model/useFunctionModelManager'
import { useToast } from '../../composables/ui/useToast'
import { useVideoCreateSession } from '../../stores/session/useVideoCreateSession'
import {
  buildSampledFramesPrompt,
  buildVideoReferencePromptContext,
  estimateSampleFrameCount,
  extractSampledVideoFrames,
  extractVideoPromptPreview,
  fetchReferenceVideoFile,
  MIN_CLIP_SECONDS,
  normalizeClipRange,
  readOrTrimReferenceVideo,
  VIDEO_PROMPT_COMPOSITION_TEMPLATE_ID,
  VIDEO_PROMPT_MIGRATION_TEMPLATE_ID,
  type VideoClipRange,
  type VideoReferenceApplicationMode,
} from '../../services/video-prompt-from-reference'
import { getI18nErrorMessage } from '../../utils/error'
import type { AppServices } from '../../types/services'
import AdaptiveModal from '../common/AdaptiveModal.vue'
import ReferenceActionButton from '../media/ReferenceActionButton.vue'
import ReferenceModelSwitch from '../media/ReferenceModelSwitch.vue'
import VideoReverseFileCard from './VideoReverseFileCard.vue'

type ReverseAnalysisMode = 'native' | 'frames'
type ReverseBusyStage = 'downloading' | 'analyzing' | 'trimming' | 'sampling'

const LARGE_VIDEO_WARNING_BYTES = 20 * 1024 * 1024
const VIDEO_FILE_EXTENSION_RE = /\.(?:mp4|webm|mov|m4v|mkv|avi|mpeg|mpg|ogv|3gp|flv|ts|wmv)$/i
const KNOWN_REVERSE_ERROR_KEYS = new Set([
  'video.reverse.urlCorsBlocked',
  'video.reverse.urlNotVideo',
  'video.reverse.urlTooLarge',
  'video.reverse.urlFetchFailed',
  'video.reverse.noVideoTrack',
  'video.reverse.noFramesExtracted',
  'video.reverse.trimUnsupported',
  'video.reverse.webcodecsUnavailable',
])

withDefaults(defineProps<{ disabled: boolean; compact?: boolean }>(), { compact: false })

const services = inject<Ref<AppServices | null>>('services', ref(null))
const openModels = inject<(tab: 'function') => void>('openModelManager', () =>
  window.dispatchEvent(new CustomEvent('model-manager:set-tab', { detail: 'function' })))
const models = useFunctionModelManager(services)
const session = useVideoCreateSession()
const toast = useToast()
const { t } = useI18n()

const show = ref(false)
const busy = ref(false)
const busyStage = ref<ReverseBusyStage>('analyzing')
const subjectBrief = ref('')
const extractVariables = ref(true)
const sourceKind = ref<'file' | 'url'>('file')
const analysisMode = ref<ReverseAnalysisMode>('native')
const preferredLocalMode = ref<ReverseAnalysisMode | null>(null)
const fileCardRef = ref<InstanceType<typeof VideoReverseFileCard> | null>(null)
const urlInput = ref<InstanceType<typeof NInput> | null>(null)
const file = shallowRef<File | null>(null)
const previewUrl = ref('')
const durationSeconds = ref<number | null>(null)
const clipRange = ref<[number, number] | null>(null)
const url = ref('')
const error = ref('')
const pendingResult = ref('')
const pendingDefaults = ref<Record<string, string>>({})
const pendingBriefChanged = ref(false)
let revision = 0
let promptOnOpen = false
let activeCancel: (() => Promise<void>) | null = null

const source = computed(() => (sourceKind.value === 'url' ? url.value.trim() : file.value))
const canGenerate = computed(() => Boolean(source.value) && !busy.value)
const canFillCurrentBrief = computed(() => {
  const current = session.state.originalPrompt.trim()
  return Boolean(current) && current !== subjectBrief.value.trim()
})
const fillCurrentBrief = () => {
  subjectBrief.value = session.state.originalPrompt.trim()
}
const pendingVariableKeys = computed(() => Object.keys(pendingDefaults.value))
const effectiveAnalysisMode = computed<ReverseAnalysisMode>(() => analysisMode.value)
const activeModelKind = computed<'video' | 'image'>(() =>
  effectiveAnalysisMode.value === 'frames' ? 'image' : 'video',
)
const sliderMax = computed(() => {
  const duration = durationSeconds.value
  if (!duration || !Number.isFinite(duration) || duration <= 0) return 0
  return Math.max(MIN_CLIP_SECONDS, Number(duration.toFixed(1)))
})
const canTrimClip = computed(() =>
  sourceKind.value === 'file' && durationSeconds.value !== null && durationSeconds.value > MIN_CLIP_SECONDS + 0.5,
)
const sliderRange = computed<[number, number]>(() => clipRange.value ?? [0, sliderMax.value])
const activeClipRange = computed<VideoClipRange | null>(() => {
  if (!canTrimClip.value || !clipRange.value) return null
  return normalizeClipRange({ start: clipRange.value[0], end: clipRange.value[1] }, durationSeconds.value)
})
const isTrimmed = computed(() => activeClipRange.value !== null)
const isLargeFile = computed(() =>
  sourceKind.value === 'file'
  && effectiveAnalysisMode.value === 'native'
  && !isTrimmed.value
  && !!file.value
  && file.value.size > LARGE_VIDEO_WARNING_BYTES,
)
const modeHintText = computed(() =>
  effectiveAnalysisMode.value === 'frames'
    ? t('video.reverse.modeFramesHint')
    : t('video.reverse.modeNativeHint'),
)
const busyStatusText = computed(() => {
  if (busyStage.value === 'downloading') return t('video.reverse.downloading')
  if (busyStage.value === 'trimming') return t('video.reverse.trimming')
  if (busyStage.value === 'sampling') return t('video.reverse.samplingFrames')
  return t('video.reverse.analyzing')
})
const formatToken = (name: string) => `{{${name}}}`

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  const kb = bytes / 1024
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`
  return `${(kb / 1024).toFixed(1)} MB`
}
function formatDuration(seconds: number): string {
  const rounded = Math.max(0, Math.round(seconds))
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, '0')}`
}
function formatClipTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds)
  const mins = Math.floor(safe / 60)
  const rem = safe - mins * 60
  const whole = Math.floor(rem)
  const tenths = Math.round((rem - whole) * 10)
  const adjWhole = tenths === 10 ? whole + 1 : whole
  const adjTenths = tenths === 10 ? 0 : tenths
  const finalMins = adjWhole >= 60 ? mins + 1 : mins
  const finalSecs = adjWhole >= 60 ? adjWhole - 60 : adjWhole
  return `${finalMins}:${String(finalSecs).padStart(2, '0')}.${adjTenths}`
}

const fileStats = computed(() => {
  if (!file.value) return ''
  const parts = [formatFileSize(file.value.size)]
  if (durationSeconds.value !== null) parts.push(formatDuration(durationSeconds.value))
  return parts.join(' · ')
})
const clipSummaryText = computed(() => {
  const [start, end] = sliderRange.value
  const startText = formatClipTimestamp(start)
  const endText = formatClipTimestamp(end)
  if (effectiveAnalysisMode.value === 'frames') {
    return t('video.reverse.clipSummaryFrames', {
      start: startText,
      end: endText,
      count: estimateSampleFrameCount(durationSeconds.value, activeClipRange.value),
    })
  }
  if (!isTrimmed.value) return t('video.reverse.clipSummaryFull', { start: startText, end: endText })
  return t('video.reverse.clipSummaryTrimmed', {
    start: startText,
    end: endText,
    duration: `${Math.max(0, end - start).toFixed(1)}s`,
  })
})

function isVideoFile(candidate: File): boolean {
  if (candidate.type && candidate.type !== 'application/octet-stream') return candidate.type.startsWith('video/')
  return VIDEO_FILE_EXTENSION_RE.test(candidate.name)
}
function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}
const hasVideoModel = () => Boolean(models.effectiveVideoUnderstandingModel?.value)
const hasImageModel = () => Boolean(models.effectiveImageRecognitionModel?.value)

function setAnalysisMode(value: string | number) {
  const mode: ReverseAnalysisMode = value === 'frames' ? 'frames' : 'native'
  analysisMode.value = mode
  preferredLocalMode.value = mode
  error.value = ''
}
function handleConfigureModel() {
  promptOnOpen = false
  openModels('function')
}

async function openModal() {
  if (show.value) return
  const at = ++revision
  show.value = true
  promptOnOpen = true
  subjectBrief.value = ''
  try {
    await models.initialize()
    if (!show.value || at !== revision || !promptOnOpen) return
    const hasVideo = hasVideoModel()
    const hasImage = hasImageModel()
    if (!hasVideo && hasImage) {
      analysisMode.value = 'frames'
      promptOnOpen = false
      return
    }
    if (hasVideo && !hasImage) {
      analysisMode.value = 'native'
      promptOnOpen = false
      return
    }
    if (hasVideo && hasImage) {
      analysisMode.value = preferredLocalMode.value ?? 'native'
      promptOnOpen = false
      return
    }
    analysisMode.value = 'native'
    promptOnOpen = false
    toast.info(t('video.reverse.noUnderstandingModel'))
    openModels('function')
  } catch (cause) {
    if (show.value && at === revision && promptOnOpen) toast.error(getI18nErrorMessage(cause))
  }
}

const syncAfterModelRefresh = async () => {
  if (!show.value) return
  try { await models.refresh() } catch { /* Keep the current selection if refresh fails. */ }
  if (show.value && !preferredLocalMode.value && !hasVideoModel() && hasImageModel()) {
    analysisMode.value = 'frames'
  }
}
useEventListener(defaultWindow, 'video-workspace-refresh-models', syncAfterModelRefresh)
useEventListener(defaultWindow, 'image-workspace-refresh-text-models', syncAfterModelRefresh)

function revokePreview() {
  if (previewUrl.value) {
    URL.revokeObjectURL(previewUrl.value)
    previewUrl.value = ''
  }
  durationSeconds.value = null
  clipRange.value = null
}
function setSelectedFile(candidate: File | null) {
  if (!candidate) return
  if (!isVideoFile(candidate)) {
    error.value = t('video.reverse.invalidFile')
    return
  }
  revokePreview()
  file.value = candidate
  error.value = ''
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    previewUrl.value = URL.createObjectURL(candidate)
  }
}
function clearFile() {
  revokePreview()
  file.value = null
  error.value = ''
}
function onLoadedMetadata(event: Event) {
  const media = event.target as HTMLVideoElement
  if (Number.isFinite(media.duration) && media.duration > 0) {
    durationSeconds.value = media.duration
    clipRange.value = [0, Math.max(MIN_CLIP_SECONDS, Number(media.duration.toFixed(1)))]
  }
}
function resetClipRange() {
  if (!durationSeconds.value) return
  clipRange.value = [0, sliderMax.value]
  fileCardRef.value?.seekTo(0)
}
function onClipRangeUpdate(value: number | number[]) {
  if (!Array.isArray(value) || value.length < 2 || !durationSeconds.value) return
  const max = sliderMax.value
  const [prevStart, prevEnd] = sliderRange.value
  let nextStart = Math.max(0, Math.min(value[0], max))
  let nextEnd = Math.max(0, Math.min(value[1], max))
  if (nextStart > nextEnd) [nextStart, nextEnd] = [nextEnd, nextStart]
  const startDelta = Math.abs(nextStart - prevStart)
  const endDelta = Math.abs(nextEnd - prevEnd)
  if (nextEnd - nextStart < MIN_CLIP_SECONDS) {
    if (startDelta >= endDelta) nextStart = Math.max(0, Number((nextEnd - MIN_CLIP_SECONDS).toFixed(1)))
    else nextEnd = Math.min(max, Number((nextStart + MIN_CLIP_SECONDS).toFixed(1)))
  }
  clipRange.value = [Number(nextStart.toFixed(1)), Number(nextEnd.toFixed(1))]
  fileCardRef.value?.seekTo(Math.min(startDelta >= endDelta ? nextStart : nextEnd, durationSeconds.value))
}
function onPaste(event: ClipboardEvent) {
  if (!show.value || busy.value || pendingResult.value) return
  const target = event.target as HTMLElement | null
  if (target?.closest('[data-testid="model-manager-dialog"]')) return
  const pastedFiles = Array.from(event.clipboardData?.files ?? [])
  if (pastedFiles.length > 0) {
    event.preventDefault()
    sourceKind.value = 'file'
    setSelectedFile(pastedFiles[0])
    return
  }
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return
  const text = event.clipboardData?.getData('text/plain')?.trim() ?? ''
  if (text && isValidHttpUrl(text)) {
    event.preventDefault()
    sourceKind.value = 'url'
    url.value = text
    error.value = ''
  }
}
function onUrlEnter() {
  if (canGenerate.value) void generate()
}
function registerCancel(at: number, cancel: () => Promise<void>) {
  if (at !== revision) {
    void cancel().catch(() => {})
    return
  }
  activeCancel = cancel
}
function cancelActiveProcessing() {
  if (!activeCancel) return
  const cancel = activeCancel
  activeCancel = null
  void cancel().catch(() => {})
}
function close() {
  revision++
  promptOnOpen = false
  cancelActiveProcessing()
  show.value = false
  busy.value = false
  busyStage.value = 'analyzing'
  fileCardRef.value?.resetDrag()
  revokePreview()
  file.value = null
  url.value = ''
  subjectBrief.value = ''
  error.value = ''
  pendingResult.value = ''
  pendingDefaults.value = {}
  pendingBriefChanged.value = false
}

watch(show, visible => {
  if (typeof window === 'undefined') return
  if (visible) window.addEventListener('paste', onPaste)
  else window.removeEventListener('paste', onPaste)
})
watch(sourceKind, async kind => {
  error.value = ''
  fileCardRef.value?.resetDrag()
  if (show.value && kind === 'url') {
    await nextTick()
    urlInput.value?.focus()
  }
})
onBeforeUnmount(() => {
  if (typeof window !== 'undefined') window.removeEventListener('paste', onPaste)
  close()
})
watch(() => session.state, close, { flush: 'sync' })
watch(source, () => { error.value = '' })

function resolveErrorText(cause: unknown): string {
  if (cause instanceof Error && KNOWN_REVERSE_ERROR_KEYS.has(cause.message)) return t(cause.message)
  return getI18nErrorMessage(cause)
}
function resolveImageUnderstandingService(app: AppServices): IImageUnderstandingService {
  const injected = (app as AppServices & { imageUnderstandingService?: IImageUnderstandingService }).imageUnderstandingService
  if (injected) return injected
  return isRunningInElectron()
    ? new ElectronImageUnderstandingServiceProxy()
    : createImageUnderstandingService({ registry: app.textAdapterRegistry })
}

async function apply(prompt: string, defaults: Record<string, string> = {}) {
  session.state.originalPrompt = prompt
  const varEntries = Object.entries(defaults).filter(([k, v]) => k.trim() && v.trim())
  if (varEntries.length > 0) {
    session.state.temporaryVariables = {
      ...(session.state.temporaryVariables ?? {}),
      ...Object.fromEntries(varEntries.map(([k, v]) => [k.trim(), v.trim()])),
    }
  }
  close()
  try {
    if (!await session.saveSession()) throw new Error(t('video.error.save'))
    toast.success(varEntries.length > 0
      ? t('video.reverse.appliedWithVars', { count: varEntries.length })
      : t('video.reverse.applied'))
  } catch (cause) {
    toast.error(getI18nErrorMessage(cause))
  }
}

async function generate() {
  const selected = source.value
  const app = services.value
  if (!selected || !canGenerate.value || !app) return
  if (typeof selected === 'string' && !isValidHttpUrl(selected)) {
    error.value = t('video.reverse.invalidUrl')
    return
  }
  if (typeof selected !== 'string' && !isVideoFile(selected)) {
    error.value = t('video.reverse.invalidFile')
    return
  }
  const at = revision
  const mode = effectiveAnalysisMode.value
  const wantVars = extractVariables.value
  const targetBrief = subjectBrief.value.trim()
  const appMode: VideoReferenceApplicationMode = targetBrief ? 'migrate' : 'replicate'
  const templateId = targetBrief
    ? VIDEO_PROMPT_MIGRATION_TEMPLATE_ID
    : VIDEO_PROMPT_COMPOSITION_TEMPLATE_ID
  const templateContext = buildVideoReferencePromptContext({
    mode: appMode,
    originalPrompt: targetBrief,
    extractVariables: wantVars,
  })
  const clip = activeClipRange.value
  const brief = session.state.originalPrompt
  busy.value = true
  busyStage.value = 'analyzing'
  error.value = ''
  try {
    await models.initialize()
    if (at !== revision) return
    let responseContent = ''
    if (mode === 'frames') {
      const key = models.effectiveImageRecognitionModel?.value ?? ''
      const modelConfig = key ? await app.modelManager?.getModel(key) : null
      if (at !== revision) return
      if (!key || !modelConfig) {
        toast.info(t('functionModel.noImageRecognitionModel'))
        handleConfigureModel()
        return
      }
      let targetFile: File
      if (typeof selected === 'string') {
        busyStage.value = 'downloading'
        targetFile = await fetchReferenceVideoFile(selected, {
          onCancelRegister: cancel => registerCancel(at, cancel),
        })
        if (at === revision) activeCancel = null
        if (at !== revision) return
      } else {
        targetFile = selected
      }
      busyStage.value = 'sampling'
      const { frames, effectiveRange } = await extractSampledVideoFrames(targetFile, {
        range: typeof selected === 'string' ? null : clip,
        isCancelled: () => at !== revision,
        onCancelRegister: cancel => registerCancel(at, cancel),
      })
      if (at === revision) activeCancel = null
      if (at !== revision) return
      busyStage.value = 'analyzing'
      const template = await app.templateManager.getTemplate(templateId)
      if (at !== revision) return
      const [instruction] = TemplateProcessor.processTemplate(template, templateContext)
      const userPrompt = buildSampledFramesPrompt(instruction.content, frames, effectiveRange)
      const understanding = resolveImageUnderstandingService(app)
      const response = await understanding.understand({
        modelConfig,
        userPrompt,
        images: frames.map(({ b64, mimeType }) => ({ b64, mimeType })),
      })
      responseContent = response.content
    } else {
      const key = models.effectiveVideoUnderstandingModel?.value ?? ''
      if (!key) {
        toast.info(t('video.reverse.noUnderstandingModel'))
        handleConfigureModel()
        return
      }
      busyStage.value = typeof selected !== 'string' && clip ? 'trimming' : 'analyzing'
      const [template, video] = await Promise.all([
        app.templateManager.getTemplate(templateId),
        typeof selected === 'string'
          ? Promise.resolve({ kind: 'url' as const, url: selected })
          : readOrTrimReferenceVideo(selected, {
              range: clip,
              duration: durationSeconds.value,
              onCancelRegister: cancel => registerCancel(at, cancel),
            }),
      ])
      if (at === revision) activeCancel = null
      if (at !== revision) return
      busyStage.value = 'analyzing'
      const [instruction] = TemplateProcessor.processTemplate(template, templateContext)
      const response = await app.llmService.sendVideoUnderstanding({ prompt: instruction.content, video }, key)
      responseContent = response.content
    }

    if (at !== revision) return
    const preview = extractVideoPromptPreview(responseContent, { extractVariables: wantVars })
    if (!preview.prompt) throw new Error(t('video.reverse.invalidResult'))
    const briefChanged = brief !== session.state.originalPrompt
    const hasVars = Object.keys(preview.variableDefaults).length > 0
    if (!briefChanged && !hasVars) {
      await apply(preview.prompt, {})
    } else {
      pendingBriefChanged.value = briefChanged
      pendingDefaults.value = { ...preview.variableDefaults }
      pendingResult.value = preview.prompt
    }
  } catch (cause) {
    if (at === revision) error.value = resolveErrorText(cause)
  } finally {
    if (at === revision) {
      activeCancel = null
      busy.value = false
      busyStage.value = 'analyzing'
    }
  }
}
</script>

<style scoped>
.video-reverse-hint { color: var(--ui-text-2); font-size: var(--ui-text-sm); line-height: 1.5; }
.video-reverse-toolbar {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
  gap: var(--ui-space-2) var(--ui-space-3); padding-bottom: var(--ui-space-3);
  border-bottom: 1px solid var(--ui-divider);
}
.video-reverse-mode__row {
  display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px;
}
.video-reverse-field, .video-reverse-mode { display: flex; flex-direction: column; gap: var(--ui-space-1); }
.video-reverse-mode__label { color: var(--ui-text-1); font-size: var(--ui-text-sm); font-weight: 600; }
.video-reverse-mode__hint { color: var(--ui-text-2); font-size: var(--ui-text-xs); line-height: 1.45; }
.video-reverse-status { display: flex; align-items: center; gap: 8px; font-size: 13px; }
.video-reverse-result {
  display: grid; gap: var(--ui-space-2); padding: var(--ui-space-3);
  border: 1px solid var(--ui-border); border-radius: var(--ui-radius-lg);
  background: var(--ui-surface-subtle); color: var(--ui-text-1);
}
.video-reverse-vars { display: grid; gap: 6px; padding-top: 6px; border-top: 1px solid var(--ui-divider); }
.video-reverse-var-row { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 8px; }
.video-reverse-var-row__name {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px; padding: 2px 6px; border-radius: var(--ui-radius-sm);
  background: var(--ui-accent-soft); color: var(--ui-accent);
}
</style>
