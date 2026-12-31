<template>
  <ThemedTooltip :label="t('favorites.dialog.reproducibility.saveTestResultExample')">
    <NButton
      :size="size"
      quaternary
      circle
      :loading="isSavingExample"
      :disabled="disabled"
      :aria-label="t('favorites.dialog.reproducibility.saveTestResultExample')"
      :data-testid="testId"
      @click="handleSaveExample"
    >
      <template #icon>
        <NIcon :size="size === 'tiny' ? 14 : 16">
          <Star />
        </NIcon>
      </template>
    </NButton>
  </ThemedTooltip>
</template>

<script setup lang="ts">
import { computed, inject, ref, type Ref } from 'vue'
import { NButton, NIcon } from 'naive-ui'
import { Star } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import type { PromptSession, VideoRun } from '@prompt-optimizer/core'

import { useToast } from '../composables/ui/useToast'
import ThemedTooltip from './common/ThemedTooltip.vue'
import { useSessionManager, type SubModeKey } from '../stores/session/useSessionManager'
import type { AppServices } from '../types/services'
import type { SaveFavoritePayload } from '../types/workspace'
import { captureAndPersistVideoFrame, isCorsOrSecurityError } from '../services/video-frame-capture'
import { buildFavoriteMediaMetadata } from '../utils/favorite-media'
import type { FavoriteReproducibilityDraft } from '../utils/favorite-reproducibility'
import { resolveSourceAssetRef } from '../utils/source-asset'
import {
  buildTestResultExampleDraft,
  buildTestResultExampleEntries,
  buildVideoResultExampleEntry,
} from '../utils/test-result-example-draft'

const props = withDefaults(defineProps<{
  subModeKey: SubModeKey
  variantId: string
  content: string
  originalContent?: string
  functionMode: 'basic' | 'context' | 'image' | 'video'
  optimizationMode?: 'system' | 'user'
  imageSubMode?: 'text2image' | 'image2image' | 'multiimage'
  videoRun?: VideoRun
  videoElement?: HTMLVideoElement | null
  videoModelLabel?: string
  videoSpecs?: string
  videoCostLabel?: string
  size?: 'tiny' | 'small'
  disabled?: boolean
  testId?: string
}>(), {
  originalContent: undefined,
  optimizationMode: undefined,
  imageSubMode: undefined,
  videoRun: undefined,
  videoElement: null,
  videoModelLabel: undefined,
  videoSpecs: undefined,
  videoCostLabel: undefined,
  size: 'small',
  disabled: false,
  testId: undefined,
})

const { t } = useI18n()
const toast = useToast()
const sessionManager = useSessionManager()
const services = inject<Ref<AppServices | null> | null>('services', null)
const appHandleSaveFavorite = inject<((data: SaveFavoritePayload) => void) | null>('handleSaveFavorite', null)
const isSavingExample = ref(false)

const effectiveContent = computed(() =>
  props.functionMode === 'video' ? (props.videoRun?.prompt || props.content) : props.content,
)
const disabled = computed(() => props.disabled || isSavingExample.value || !effectiveContent.value.trim())

const openSaveFavoriteDialog = (
  session: PromptSession | null,
  content: string,
  reproducibilityDraft: FavoriteReproducibilityDraft,
  metadata?: Record<string, unknown>,
) => {
  if (!appHandleSaveFavorite) {
    toast.error(t('toast.error.favoriteNotInitialized'))
    return
  }

  appHandleSaveFavorite({
    content,
    originalContent: props.originalContent,
    candidateSource: session ? resolveSourceAssetRef(session.origin, session.assetBinding) : undefined,
    prefill: {
      functionMode: props.functionMode,
      optimizationMode: props.optimizationMode,
      imageSubMode: props.imageSubMode,
      ...(metadata ? { metadata } : {}),
      reproducibilityDraft,
      updateIntent: 'examples',
    },
  })
}

const handleSaveVideoExample = async () => {
  const run = props.videoRun
  if (!run) {
    toast.warning(t('favorites.dialog.reproducibility.noTestResultToSave'))
    return
  }

  const targetStorage = services?.value?.favoriteImageStorageService || services?.value?.imageStorageService
  const isExpired = !!run.expiresAt && run.expiresAt <= Date.now()
  let coverAssetId: string | undefined
  let releaseCoverLease: (() => void) | undefined

  if (run.videoUrl && !isExpired && targetStorage) {
    try {
      const captured = await captureAndPersistVideoFrame(run.videoUrl, targetStorage, {
        target: 'first',
        videoElement: props.videoElement,
        metadata: {
          prompt: run.prompt,
          modelId: run.modelId,
          configId: run.configId,
        },
      })
      coverAssetId = captured.assetId
      releaseCoverLease = captured.release
    } catch (error) {
      toast.warning(
        t(isCorsOrSecurityError(error) ? 'mediaHandoff.coverCaptureSkippedCors' : 'mediaHandoff.coverCaptureSkipped'),
      )
    }
  }

  try {
    const entry = buildVideoResultExampleEntry({
      run,
      coverAssetId,
      modelName: props.videoModelLabel,
      specs: props.videoSpecs,
      costLabel: props.videoCostLabel,
    })
    const reproducibilityDraft = buildTestResultExampleDraft([entry], run.prompt)
    const media = buildFavoriteMediaMetadata({
      coverAssetId,
      coverUrl: !coverAssetId && run.coverUrl ? run.coverUrl : undefined,
      assetIds: coverAssetId ? [coverAssetId] : [],
    })
    openSaveFavoriteDialog(
      null,
      run.prompt,
      reproducibilityDraft,
      media ? { media } : undefined,
    )
  } finally {
    releaseCoverLease?.()
  }
}

const handleSaveExample = async () => {
  if (disabled.value) return

  isSavingExample.value = true
  try {
    if (props.functionMode === 'video') {
      await handleSaveVideoExample()
      return
    }

    const session = await sessionManager.getHydratedPromptSession(props.subModeKey)
    const entries = buildTestResultExampleEntries(session, [props.variantId])
    if (entries.length === 0) {
      toast.warning(t('favorites.dialog.reproducibility.noTestResultToSave'))
      return
    }

    const reproducibilityDraft = buildTestResultExampleDraft(entries)

    openSaveFavoriteDialog(session, entries[0]?.promptText ?? props.content, reproducibilityDraft)
  } finally {
    isSavingExample.value = false
  }
}
</script>
