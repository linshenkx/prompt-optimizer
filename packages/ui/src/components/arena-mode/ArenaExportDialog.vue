<template>
  <NModal
    :show="show"
    preset="card"
    :title="t('arena.export.title')"
    :style="{ width: 'min(96vw, 1140px)' }"
    :mask-closable="!exporting"
    @update:show="handleShowUpdate"
  >
    <div class="arena-export-dialog">
      <NAlert type="info" :show-icon="false">
        {{ t('arena.export.hint') }}
      </NAlert>

      <div class="arena-export-dialog__body">
        <NCard class="arena-export-dialog__card" size="small" :segmented="{ content: true }">
          <NSpace vertical :size="14">
            <div class="arena-export-dialog__option">
              <NCheckbox v-model:checked="anonymous" data-testid="arena-export-anonymous">
                {{ t('arena.export.anonymousOption') }}
              </NCheckbox>
              <NText depth="3" class="arena-export-dialog__option-hint">
                {{ t('arena.export.anonymousHint') }}
              </NText>
            </div>
            <div class="arena-export-dialog__option">
              <NCheckbox v-model:checked="watermark" data-testid="arena-export-watermark">
                {{ t('arena.export.watermarkOption') }}
              </NCheckbox>
            </div>
            <NAlert type="success" :show-icon="false" class="arena-export-dialog__security">
              {{ t('arena.export.securityNote') }}
            </NAlert>
          </NSpace>
        </NCard>

        <NCard class="arena-export-dialog__card arena-export-dialog__preview-card" size="small" :segmented="{ content: true }">
          <template #header>{{ t('arena.export.previewTitle') }}</template>
          <template #header-extra>
            <NRadioGroup v-model:value="previewFormat" size="small">
              <NRadioButton value="html">{{ t('arena.export.previewHtml') }}</NRadioButton>
              <NRadioButton value="png">{{ t('arena.export.previewPng') }}</NRadioButton>
              <NRadioButton value="markdown">{{ t('arena.export.previewMarkdown') }}</NRadioButton>
            </NRadioGroup>
          </template>

          <div class="arena-export-dialog__preview-stage" data-testid="arena-export-preview">
            <div v-if="previewLoading" class="arena-export-dialog__preview-state">
              <NSpin size="small" />
              <NText depth="3">{{ t('arena.export.previewLoading') }}</NText>
            </div>
            <NAlert v-else-if="previewError" type="error" :show-icon="false">
              {{ previewError }}
            </NAlert>
            <iframe
              v-else-if="previewFormat === 'html' && previewHtml"
              class="arena-export-dialog__preview-frame"
              data-testid="arena-export-preview-html"
              :title="t('arena.export.previewTitle')"
              sandbox="allow-scripts"
              :srcdoc="previewHtml"
            />
            <img
              v-else-if="previewFormat === 'png' && previewImageUrl"
              class="arena-export-dialog__preview-image"
              data-testid="arena-export-preview-png"
              :src="previewImageUrl"
              :alt="t('arena.export.previewPngAlt')"
            />
            <pre
              v-else-if="previewFormat === 'markdown' && previewMarkdown"
              class="arena-export-dialog__preview-md"
              data-testid="arena-export-preview-markdown"
            >{{ previewMarkdown }}</pre>
            <NEmpty v-else :description="t('arena.export.previewEmpty')" />
          </div>
        </NCard>
      </div>

      <div class="arena-export-dialog__footer">
        <NButton :disabled="exporting" @click="handleShowUpdate(false)">
          {{ t('arena.export.cancel') }}
        </NButton>
        <div class="arena-export-dialog__actions">
          <NButton
            secondary
            data-testid="arena-export-copy-markdown"
            :disabled="exporting"
            @click="handleCopyMarkdown"
          >
            {{ t('arena.export.copyMarkdown') }}
          </NButton>
          <NButton
            secondary
            data-testid="arena-export-png"
            :loading="exportingFormat === 'png'"
            :disabled="exporting"
            @click="handleExport('png')"
          >
            {{ t('arena.export.exportPng') }}
          </NButton>
          <NButton
            type="primary"
            data-testid="arena-export-html"
            :loading="exportingFormat === 'html'"
            :disabled="exporting"
            @click="handleExport('html')"
          >
            {{ t('arena.export.exportHtml') }}
          </NButton>
        </div>
      </div>
    </div>
  </NModal>
</template>

<script setup lang="ts">
import NModal from '../common/AdaptiveModal.vue'
import { computed, onUnmounted, ref, watch, type Ref } from 'vue'
import {
  NAlert,
  NButton,
  NCard,
  NCheckbox,
  NEmpty,
  NRadioButton,
  NRadioGroup,
  NSpace,
  NSpin,
  NText,
} from 'naive-ui'
import { useI18n } from 'vue-i18n'
import type { ArenaContestant, ArenaState } from '@prompt-optimizer/core'
import { getPiniaServices } from '../../plugins/pinia'
import { useClipboard } from '../../composables/ui/useClipboard'
import { useToast } from '../../composables/ui/useToast'
import {
  buildArenaExportData,
  buildArenaMarkdownSummary,
  type ArenaExportLabels,
} from '../../utils/arena-export-shared'
import { createArenaHtmlReport } from '../../utils/arena-export-html'
import { createArenaComparisonPng } from '../../utils/arena-export-png'

const props = withDefaults(defineProps<{
  show: boolean
  state: ArenaState
  contestants: ArenaContestant[]
  defaultAnonymous?: boolean
  resolveDisplayName?: (contestant: ArenaContestant) => string
  resolveProviderName?: (contestant: ArenaContestant) => string
}>(), {
  defaultAnonymous: false,
  resolveDisplayName: undefined,
  resolveProviderName: undefined,
})

const emit = defineEmits<{
  'update:show': [value: boolean]
}>()

const { t, locale } = useI18n() as unknown as {
  t: (key: string, params?: Record<string, unknown>) => string
  locale: Ref<string>
}
const { copyText } = useClipboard()
const toast = useToast()

const anonymous = ref(false)
const watermark = ref(true)
const previewFormat = ref<'html' | 'png' | 'markdown'>('html')
const previewHtml = ref('')
const previewImageUrl = ref('')
const previewMarkdown = ref('')
const previewLoading = ref(false)
const previewError = ref('')
const exportingFormat = ref<'html' | 'png' | null>(null)
const exporting = computed(() => exportingFormat.value !== null)
let previewTimer: ReturnType<typeof setTimeout> | null = null
let previewBuildId = 0

const buildLabels = (): ArenaExportLabels => ({
  htmlLang: String(locale.value || 'en-US'),
  titleSuffix: t('arena.export.doc.titleSuffix'),
  eyebrow: t('arena.export.doc.eyebrow'),
  eyebrowBlind: t('arena.export.doc.eyebrowBlind'),
  promptTitle: t('arena.export.doc.promptTitle'),
  referenceImagesTitle: t('arena.export.doc.referenceImagesTitle'),
  columnsTitle: t('arena.export.doc.columnsTitle'),
  reasoningTitle: t('arena.export.doc.reasoningTitle'),
  outputTitle: t('arena.export.doc.outputTitle'),
  previewTab: t('arena.export.doc.previewTab'),
  sourceTab: t('arena.export.doc.sourceTab'),
  copyButton: t('arena.export.doc.copyButton'),
  copiedButton: t('arena.export.doc.copiedButton'),
  copyFailedButton: t('arena.export.doc.copyFailedButton'),
  gridView: t('arena.export.doc.gridView'),
  stackView: t('arena.export.doc.stackView'),
  emptyOutput: t('arena.export.doc.emptyOutput'),
  errorPrefix: t('arena.export.doc.errorPrefix'),
  truncatedNote: t('arena.export.doc.truncatedNote'),
  pngImportNote: t('arena.export.doc.pngImportNote'),
  htmlArtifactTitle: t('arena.export.doc.htmlArtifactTitle'),
  htmlArtifactHint: t('arena.export.doc.htmlArtifactHint'),
  htmlArtifactLines: (count) => t('arena.export.doc.htmlArtifactLines', { count }),
  svgPreviewBadge: t('arena.export.doc.svgPreviewBadge'),
  videoPreviewBadge: t('arena.export.doc.videoPreviewBadge'),
  videoOpenLink: t('arena.export.doc.videoOpenLink'),
  videoExpiredNote: t('arena.export.doc.videoExpiredNote'),
  statusSuccess: t('arena.export.doc.statusSuccess'),
  statusError: t('arena.export.doc.statusError'),
  statusCancelled: t('arena.export.doc.statusCancelled'),
  statusRunning: t('arena.export.doc.statusRunning'),
  statusPending: t('arena.export.doc.statusPending'),
  markdownModel: t('arena.export.doc.markdownModel'),
  markdownParams: t('arena.export.doc.markdownParams'),
  markdownStatus: t('arena.export.doc.markdownStatus'),
  markdownTtft: t('arena.export.doc.markdownTtft'),
  markdownDuration: t('arena.export.doc.markdownDuration'),
  markdownSpeed: t('arena.export.doc.markdownSpeed'),
  markdownTokens: t('arena.export.doc.markdownTokens'),
  markdownExcerpt: t('arena.export.doc.markdownExcerpt'),
  markdownRefImages: (count) => t('arena.export.doc.markdownRefImages', { count }),
  blindModeLabel: t('arena.export.doc.blindModeLabel'),
  modelLabel: (letter) => t('arena.blind.modelLabel', { letter }),
})

const buildData = () =>
  buildArenaExportData({
    state: props.state,
    contestants: props.contestants,
    anonymous: anonymous.value,
    watermark: watermark.value,
    modelLabel: (letter) => t('arena.blind.modelLabel', { letter }),
    resolveDisplayName: props.resolveDisplayName,
    resolveProviderName: props.resolveProviderName,
    imageStorageService: getPiniaServices()?.imageStorageService,
  })

const revokePreviewUrl = () => {
  if (previewImageUrl.value && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    URL.revokeObjectURL(previewImageUrl.value)
  }
  previewImageUrl.value = ''
}

const clearPreview = () => {
  if (previewTimer) {
    clearTimeout(previewTimer)
    previewTimer = null
  }
  previewBuildId += 1
  previewLoading.value = false
  previewError.value = ''
  previewHtml.value = ''
  previewMarkdown.value = ''
  revokePreviewUrl()
}

const handleShowUpdate = (value: boolean) => {
  if (exporting.value) return
  emit('update:show', value)
}

const refreshPreview = async () => {
  if (!props.show) {
    clearPreview()
    return
  }
  const buildId = previewBuildId + 1
  previewBuildId = buildId
  previewLoading.value = true
  previewError.value = ''

  try {
    const data = await buildData()
    const labels = buildLabels()
    if (buildId !== previewBuildId) return

    if (previewFormat.value === 'markdown') {
      previewMarkdown.value = buildArenaMarkdownSummary(data, labels)
      previewHtml.value = ''
      revokePreviewUrl()
    } else if (previewFormat.value === 'html') {
      const report = createArenaHtmlReport({ data, labels })
      previewHtml.value = report.html
      previewMarkdown.value = ''
      revokePreviewUrl()
    } else {
      const png = await createArenaComparisonPng({ data, labels })
      if (buildId !== previewBuildId) return
      if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
        throw new Error(t('arena.export.previewObjectUrlUnavailable'))
      }
      previewHtml.value = ''
      previewMarkdown.value = ''
      revokePreviewUrl()
      previewImageUrl.value = URL.createObjectURL(png.blob)
    }
  } catch (error) {
    if (buildId !== previewBuildId) return
    previewHtml.value = ''
    previewMarkdown.value = ''
    revokePreviewUrl()
    previewError.value = `${t('arena.export.previewFailed')}: ${error instanceof Error ? error.message : String(error)}`
  } finally {
    if (buildId === previewBuildId) previewLoading.value = false
  }
}

const schedulePreviewRefresh = () => {
  if (!props.show) {
    clearPreview()
    return
  }
  if (previewTimer) clearTimeout(previewTimer)
  previewTimer = setTimeout(() => {
    previewTimer = null
    void refreshPreview()
  }, 180)
}

watch(
  () => props.show,
  (visible) => {
    if (!visible) {
      clearPreview()
      return
    }
    anonymous.value = Boolean(props.defaultAnonymous)
    watermark.value = true
    previewFormat.value = 'html'
    schedulePreviewRefresh()
  },
)

watch([anonymous, watermark, previewFormat, () => String(locale.value || '')], () => {
  if (props.show) schedulePreviewRefresh()
})

onUnmounted(clearPreview)

const buildFilenameBase = () => {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
  const mode = anonymous.value ? 'blind' : 'arena'
  return `${mode}-benchmark-${stamp}`
}

const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

const handleCopyMarkdown = async () => {
  try {
    const data = await buildData()
    const md = buildArenaMarkdownSummary(data, buildLabels())
    await copyText(md)
    toast.success(t('arena.export.markdownCopied'))
  } catch (error) {
    toast.error(`${t('arena.export.markdownCopyFailed')}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

const handleExport = async (format: 'html' | 'png') => {
  exportingFormat.value = format
  try {
    const data = await buildData()
    const labels = buildLabels()
    if (format === 'html') {
      const report = createArenaHtmlReport({ data, labels })
      downloadBlob(report.blob, `${buildFilenameBase()}.html`)
    } else {
      const png = await createArenaComparisonPng({ data, labels })
      downloadBlob(png.blob, `${buildFilenameBase()}.png`)
    }
    toast.success(t('arena.export.exportSuccess'))
  } catch (error) {
    toast.error(`${t('arena.export.exportFailed')}: ${error instanceof Error ? error.message : String(error)}`)
  } finally {
    exportingFormat.value = null
  }
}
</script>

<style scoped>
.arena-export-dialog {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--ui-space-4);
}

.arena-export-dialog__body {
  display: grid;
  grid-template-columns: minmax(0, 18rem) minmax(0, 1fr);
  align-items: start;
  gap: var(--ui-space-4);
}

.arena-export-dialog__card {
  min-width: 0;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-lg);
  background: var(--ui-surface);
}

.arena-export-dialog__option {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.arena-export-dialog__option-hint {
  font-size: var(--ui-text-xs);
  line-height: 1.5;
  padding-inline-start: 22px;
}

.arena-export-dialog__security {
  font-size: var(--ui-text-xs);
  line-height: 1.5;
}

.arena-export-dialog__preview-stage {
  height: clamp(18rem, 62vh, 42rem);
  overflow: auto;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-md);
  background: var(--ui-surface-muted);
}

.arena-export-dialog__preview-state,
.arena-export-dialog__preview-stage > :deep(.n-empty) {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  gap: var(--ui-space-2);
}

.arena-export-dialog__preview-frame {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
  background: var(--ui-surface);
}

.arena-export-dialog__preview-image {
  display: block;
  width: min(100%, 960px);
  margin-inline: auto;
}

.arena-export-dialog__preview-md {
  margin: 0;
  padding: 16px;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: "JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
  line-height: 1.65;
}

.arena-export-dialog__footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: var(--ui-space-2);
  padding-top: var(--ui-space-3);
  border-top: 1px solid var(--ui-divider);
}

.arena-export-dialog__actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ui-space-2);
}

@media (max-width: 900px) {
  .arena-export-dialog__body {
    grid-template-columns: minmax(0, 1fr);
    gap: var(--ui-space-3);
  }
}
</style>
