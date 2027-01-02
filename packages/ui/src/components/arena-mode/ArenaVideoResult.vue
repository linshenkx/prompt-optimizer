<template>
  <div class="arena-video-result" data-testid="arena-video-result">
    <div v-if="!result" class="arena-video-empty">
      <Film :size="24" class="arena-video-empty__icon" />
      <span>{{ t('test.emptyHint.arena') }}</span>
    </div>

    <template v-else>
      <div class="arena-video-status-row">
        <span class="arena-video-status-pill" :class="`arena-video-status-pill--${videoStatus}`" data-testid="arena-video-status">
          <NSpin v-if="isRunning" :size="11" />
          {{ statusLabel }}
        </span>
        <span v-if="elapsedText" class="arena-video-elapsed" data-testid="arena-video-elapsed">
          {{ t('video.taskElapsed', { time: elapsedText }) }}
        </span>
        <span v-if="specsSummary" class="arena-video-specs">{{ specsSummary }}</span>
      </div>

      <video
        v-if="hasPlayableVideo"
        :key="result.runId + ':' + video?.videoUrl"
        class="arena-video-player"
        controls
        playsinline
        preload="metadata"
        :poster="coverDataUrl || undefined"
        :src="video?.videoUrl"
        :aria-label="displayLabel"
        data-testid="arena-video-player"
      />

      <div v-else-if="video?.coverImage" class="arena-video-cover-fallback" data-testid="arena-video-cover-fallback">
        <ArenaImage :asset-id="video.coverImage.id" :label="displayLabel" :width="280" />
        <p v-if="expired" class="arena-video-note">{{ t('video.linkExpired') }}</p>
      </div>

      <p v-else-if="expired" class="arena-video-note">{{ t('video.linkExpired') }}</p>

      <div class="arena-video-actions">
        <NButton
          v-if="isRunning"
          size="tiny"
          secondary
          type="warning"
          data-testid="arena-video-stop"
          @click="emit('stop')"
        >
          {{ t('video.cancel') }}
        </NButton>
        <NButton
          v-if="canRefresh"
          size="tiny"
          secondary
          :loading="refreshing"
          data-testid="arena-video-refresh"
          @click="handleRefresh"
        >
          <template #icon><RefreshCw :size="12" /></template>
          {{ t('video.refresh') }}
        </NButton>
        <template v-if="hasPlayableVideo">
          <NButton size="tiny" secondary :loading="downloading" @click="downloadVideo">
            <template #icon><Download :size="12" /></template>
            {{ t('video.download') }}
          </NButton>
          <NButton
            v-if="video?.videoUrl && !video.videoUrl.startsWith('data:')"
            size="tiny"
            quaternary
            tag="a"
            :href="video?.videoUrl"
            target="_blank"
            rel="noopener noreferrer"
            :aria-label="t('video.open')"
            :title="t('video.open')"
          >
            <template #icon><ExternalLink :size="12" /></template>
          </NButton>
        </template>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Download, ExternalLink, Film, RefreshCw } from '@lucide/vue'
import { NButton, NSpin } from 'naive-ui'
import type { ArenaResult } from '@prompt-optimizer/core'
import { getPiniaServices } from '../../plugins/pinia'
import { isVideoExtension } from '../../stores/session/useVideoCreateSession'
import { useToast } from '../../composables/ui/useToast'
import { useVideoSettings } from '../video-mode/useVideoSettings'
import ArenaImage from './ArenaImage.vue'

const props = defineProps<{
  result?: ArenaResult
  displayLabel: string
  busy: boolean
}>()

const emit = defineEmits<{
  stop: []
  refresh: []
}>()

const { t } = useI18n()
const toast = useToast()
const { paramLabel } = useVideoSettings()

const now = ref(Date.now())
let timer: ReturnType<typeof setInterval> | null = null
const startTimer = () => {
  if (timer) return
  timer = setInterval(() => { now.value = Date.now() }, 1000)
}
const stopTimer = () => {
  if (!timer) return
  clearInterval(timer)
  timer = null
}

const video = computed(() => props.result?.video)
const isRunning = computed(() => props.busy || props.result?.status === 'running')
watch(isRunning, (active) => { if (active) startTimer(); else stopTimer() }, { immediate: true })
onUnmounted(stopTimer)

const videoStatus = computed(() => {
  if (props.result?.status === 'cancelled') return 'cancelled'
  return video.value?.status ?? (props.result?.status === 'error' ? 'failed' : 'submitting')
})

const statusLabel = computed(() => t('video.status.' + videoStatus.value))

const expired = computed(() => Boolean(video.value?.expiresAt && video.value.expiresAt <= now.value))
const hasPlayableVideo = computed(() => Boolean(video.value?.videoUrl && !expired.value))

const elapsedText = computed(() => {
  if (!isRunning.value) return ''
  const started = video.value?.submittedAt ?? props.result?.startedAt
  if (!started) return ''
  const seconds = Math.max(0, Math.floor((now.value - started) / 1000))
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0')
  const ss = String(seconds % 60).padStart(2, '0')
  return `${mm}:${ss}`
})

const specsSummary = computed(() => {
  const params = video.value?.params
  if (!params) return ''
  const parts: string[] = []
  for (const key of ['resolution', 'ratio', 'duration', 'audio'] as const) {
    const val = params[key]
    if (val === undefined) continue
    if (key === 'audio' && val === false) continue
    parts.push(paramLabel(key, val))
  }
  return parts.join(' · ')
})

const canRefresh = computed(() =>
  !isVideoExtension() &&
  !isRunning.value &&
  Boolean(video.value?.taskId) &&
  (expired.value || (videoStatus.value === 'succeeded' && !hasPlayableVideo.value) || ['queued', 'running', 'unknown'].includes(videoStatus.value) || props.result?.error === 'arena.videoInterrupted'),
)

const coverDataUrl = ref('')
watch(
  () => video.value?.coverImage?.id,
  async (assetId) => {
    coverDataUrl.value = ''
    if (!assetId) return
    try {
      const stored = await getPiniaServices()?.imageStorageService?.getImage(assetId)
      if (stored?.data) {
        coverDataUrl.value = `data:${stored.metadata.mimeType || 'image/jpeg'};base64,${stored.data}`
      }
    } catch {
      // Ignore missing cover asset
    }
  },
  { immediate: true },
)

const refreshing = ref(false)
const handleRefresh = async () => {
  if (refreshing.value) return
  refreshing.value = true
  try {
    emit('refresh')
  } finally {
    refreshing.value = false
  }
}

const downloading = ref(false)
const downloadVideo = async () => {
  const url = video.value?.videoUrl
  if (!url || downloading.value) return
  downloading.value = true
  try {
    if (window.electronAPI?.video?.downloadResult && url.startsWith('https://')) {
      await window.electronAPI.video.downloadResult(url)
      return
    }
    const resp = await fetch(url, { cache: 'no-store' })
    if (!resp.ok) throw new Error(String(resp.status))
    const blobUrl = URL.createObjectURL(await resp.blob())
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = `${video.value?.taskId || 'arena-video'}.mp4`
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(blobUrl), 1000)
  } catch {
    const a = document.createElement('a')
    a.href = url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    a.click()
    toast.info(t('video.downloadFallback'))
  } finally {
    downloading.value = false
  }
}
</script>

<style scoped>
.arena-video-result {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  min-height: 0;
  overflow: auto;
}
.arena-video-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--ui-text-3);
  font-size: var(--ui-text-sm);
  text-align: center;
  padding: 20px;
}
.arena-video-empty__icon {
  opacity: 0.45;
}
.arena-video-status-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  font-size: var(--ui-text-xs);
  color: var(--ui-text-2);
}
.arena-video-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: var(--ui-radius-pill);
  background: var(--ui-surface-well);
  color: var(--ui-text-2);
  font-weight: 500;
}
.arena-video-status-pill--succeeded {
  background: var(--ui-success-soft, rgba(46, 158, 91, 0.14));
  color: var(--ui-success, #2e9e5b);
}
.arena-video-status-pill--failed,
.arena-video-status-pill--expired {
  background: rgba(208, 48, 80, 0.12);
  color: #d03050;
}
.arena-video-elapsed {
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-3);
}
.arena-video-specs {
  color: var(--ui-text-3);
}
.arena-video-player {
  display: block;
  width: 100%;
  max-height: 360px;
  background: #000;
  border-radius: var(--ui-radius-md);
  object-fit: contain;
}
.arena-video-cover-fallback {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.arena-video-note {
  margin: 0;
  font-size: var(--ui-text-xs);
  color: var(--ui-text-3);
}
.arena-video-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.arena-video-actions:empty {
  display: none;
}
</style>
