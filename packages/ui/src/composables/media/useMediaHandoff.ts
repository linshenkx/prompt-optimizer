import { inject, ref } from 'vue'
import { routerKey } from 'vue-router'
import { useI18n } from 'vue-i18n'
import {
  MAX_STORED_VIDEO_REFERENCES,
  type VideoReferenceRole,
} from '@prompt-optimizer/core'
import { getPiniaServices } from '../../plugins/pinia'
import { useImageImage2ImageSession } from '../../stores/session/useImageImage2ImageSession'
import { useImageMultiImageSession } from '../../stores/session/useImageMultiImageSession'
import { useArenaSession } from '../../stores/session/useArenaSession'
import { isVideoExtension, useVideoCreateSession } from '../../stores/session/useVideoCreateSession'
import {
  pauseImageStorageGc,
  queueImageStorageMaintenance,
} from '../../stores/session/imageStorageMaintenance'
import {
  normalizeGeneratedImagePayload,
  persistImagePayloadAsAssetId,
} from '../../utils/image-asset-storage'
import {
  estimateImageRequestBytes,
  MULTIIMAGE_MAX_REQUEST_BYTES,
} from '../../utils/image-batch-budget'
import { formatImageBytes } from '../../utils/image-compression'
import { useToast } from '../ui/useToast'
import { useConfirmDialog } from '../ui/useConfirmDialog'

export type MediaHandoffTarget =
  | 'i2i'
  | 'multiimage'
  | 'video-first'
  | 'video-last'
  | 'video-reference'
  | 'arena'

export interface MediaHandoffSource {
  _type?: string
  id?: string
  assetId?: string | null
  b64?: string | null
  mimeType?: string | null
  url?: string | null
  name?: string
}

export interface VideoHandoffOptions {
  clearLastFrame?: boolean
  nextShot?: boolean
  releaseLease?: () => void
  /** Skip navigation when caller already sits on the target route. */
  skipNavigate?: boolean
}

type ResolvedMediaAsset = {
  assetId: string
  b64: string
  mimeType: string
  name: string
}

const extensionFromMime = (mimeType: string): string => {
  const normalized = mimeType.toLowerCase().split(';')[0]?.trim()
  if (normalized === 'image/jpeg' || normalized === 'image/jpg') return 'jpg'
  if (normalized === 'image/webp') return 'webp'
  if (normalized === 'image/gif') return 'gif'
  return 'png'
}

const defaultImageName = (assetId: string, mimeType: string, customName?: string): string => {
  const trimmed = customName?.trim()
  if (trimmed) return trimmed
  return `${assetId.slice(0, 16)}.${extensionFromMime(mimeType)}`
}

export function useMediaHandoff() {
  const { t } = useI18n()
  const toast = useToast()
  const dialog = useConfirmDialog()
  const router = inject(routerKey, null)
  const handingOff = ref(false)

  const resolveAndPersistSource = async (
    source: MediaHandoffSource,
  ): Promise<ResolvedMediaAsset | null> => {
    const storageService = getPiniaServices()?.imageStorageService
    if (!storageService) return null

    // Execute storage lookup/write inside maintenance queue, then return before
    // any target session saveSession() call to avoid re-entering the FIFO queue.
    return await queueImageStorageMaintenance(async () => {
      const candidateAssetId = source.assetId || (source._type === 'image-ref' ? source.id : undefined)
      if (candidateAssetId) {
        const stored = await storageService.getImage(candidateAssetId)
        if (stored?.data) {
          const mimeType = stored.metadata.mimeType || source.mimeType || 'image/png'
          return {
            assetId: candidateAssetId,
            b64: stored.data,
            mimeType,
            name: defaultImageName(candidateAssetId, mimeType, source.name),
          }
        }
      }

      const payload = await normalizeGeneratedImagePayload({
        ...(source.b64 ? { b64: source.b64 } : {}),
        ...(source.url ? { url: source.url } : {}),
        ...(source.mimeType ? { mimeType: source.mimeType } : {}),
      })
      if (!payload?.b64) return null

      const assetId = await persistImagePayloadAsAssetId({
        payload,
        storageService,
        sourceType: 'generated',
      })
      if (!assetId) return null

      return {
        assetId,
        b64: payload.b64,
        mimeType: payload.mimeType || 'image/png',
        name: defaultImageName(assetId, payload.mimeType || 'image/png', source.name),
      }
    })
  }

  const navigateTo = async (path: string, skipNavigate = false) => {
    if (skipNavigate || !router) return
    if (router.currentRoute?.value?.path === path) return
    await router.push(path)
  }

  const sendToImage2Image = async (
    source: MediaHandoffSource,
    options: { releaseLease?: () => void; skipNavigate?: boolean } = {},
  ): Promise<boolean> => {
    const i2iSession = useImageImage2ImageSession()
    if (i2iSession.inputImageB64 || i2iSession.inputImageId) {
      const confirmed = await dialog.warning({
        title: t('mediaHandoff.confirmReplaceI2ITitle'),
        content: t('mediaHandoff.confirmReplaceI2IContent'),
        positiveText: t('mediaHandoff.confirmReplaceAction'),
        negativeText: t('common.cancel'),
      })
      if (!confirmed) {
        options.releaseLease?.()
        return false
      }
    }

    const release = pauseImageStorageGc()
    try {
      const resolved = await resolveAndPersistSource(source)
      if (!resolved) {
        toast.error(t('mediaHandoff.sourceUnavailable'))
        return false
      }

      const prevB64 = i2iSession.inputImageB64
      const prevMime = i2iSession.inputImageMime
      const prevId = i2iSession.inputImageId
      i2iSession.updateInputImage(resolved.b64, resolved.mimeType, resolved.assetId)
      const saved = await i2iSession.saveSession()
      if (!saved) {
        i2iSession.updateInputImage(prevB64, prevMime, prevId ?? undefined)
        toast.error(t('mediaHandoff.targetSaveFailed'))
        return false
      }

      toast.success(t('mediaHandoff.sentToI2I'))
      await navigateTo('/image/image2image', options.skipNavigate)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('mediaHandoff.sourceUnavailable'))
      return false
    } finally {
      release()
      options.releaseLease?.()
    }
  }

  const sendToMultiImage = async (
    source: MediaHandoffSource,
    options: { releaseLease?: () => void; skipNavigate?: boolean } = {},
  ): Promise<boolean> => {
    const multiSession = useImageMultiImageSession()
    const release = pauseImageStorageGc()
    try {
      const resolved = await resolveAndPersistSource(source)
      if (!resolved) {
        toast.error(t('mediaHandoff.sourceUnavailable'))
        return false
      }

      const prevIds = new Set(multiSession.inputImages.map((item) => item.id))
      await multiSession.addInputImage({
        assetId: resolved.assetId,
        b64: resolved.b64,
        mimeType: resolved.mimeType,
      })
      const added = multiSession.inputImages.find((item) => !prevIds.has(item.id))
      const saved = await multiSession.saveSession()
      if (!saved) {
        if (added) multiSession.removeInputImage(added.id)
        toast.error(t('mediaHandoff.targetSaveFailed'))
        return false
      }

      const estimatedBytes = estimateImageRequestBytes(multiSession.inputImages)
      if (estimatedBytes > MULTIIMAGE_MAX_REQUEST_BYTES) {
        toast.warning(t('mediaHandoff.sentToMultiImageBudgetWarning', {
          limit: formatImageBytes(MULTIIMAGE_MAX_REQUEST_BYTES),
        }))
      } else {
        toast.success(t('mediaHandoff.sentToMultiImage'))
      }

      await navigateTo('/image/multiimage', options.skipNavigate)
      return true
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('mediaHandoff.sourceUnavailable'))
      return false
    } finally {
      release()
      options.releaseLease?.()
    }
  }

  const sendToVideo = async (
    source: MediaHandoffSource,
    role: VideoReferenceRole,
    options: VideoHandoffOptions = {},
  ): Promise<boolean> => {
    if (isVideoExtension()) {
      options.releaseLease?.()
      toast.warning(t('mediaHandoff.videoExtensionDisabled'))
      return false
    }

    const videoSession = useVideoCreateSession()
    if (videoSession.optimizing || videoSession.iterating) {
      options.releaseLease?.()
      toast.warning(t('mediaHandoff.videoBusy'))
      return false
    }

    if (role === 'reference_image' && videoSession.referenceImages.length >= MAX_STORED_VIDEO_REFERENCES) {
      options.releaseLease?.()
      toast.warning(t('video.error.tooManyReferences', { max: MAX_STORED_VIDEO_REFERENCES }))
      return false
    }

    if (role === 'last_frame' && !videoSession.firstFrame) {
      options.releaseLease?.()
      toast.warning(t('video.addFirstFrame'))
      return false
    }

    const release = pauseImageStorageGc()
    let leaseHandedToStore = false
    try {
      const resolved = await resolveAndPersistSource(source)
      if (!resolved) {
        toast.error(t('mediaHandoff.sourceUnavailable'))
        return false
      }

      const capabilityMode = role === 'reference_image' ? 'references' : 'frames'
      const combinedRelease = () => {
        release()
        options.releaseLease?.()
      }
      leaseHandedToStore = true
      const saved = await videoSession.attachAssetImage({
        assetId: resolved.assetId,
        name: resolved.name,
        role,
        capabilityMode,
        clearLastFrame: options.clearLastFrame,
        releaseLease: combinedRelease,
      })
      if (!saved) {
        toast.error(t('mediaHandoff.targetSaveFailed'))
        return false
      }

      if (role === 'first_frame') {
        toast.success(t(options.nextShot ? 'mediaHandoff.sentToVideoFirstFrameNextShot' : 'mediaHandoff.sentToVideoFirstFrame'))
      } else if (role === 'last_frame') {
        toast.success(t('mediaHandoff.sentToVideoLastFrame'))
      } else {
        toast.success(t('mediaHandoff.sentToVideoReference'))
      }

      await navigateTo('/video/create', options.skipNavigate)
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (message === 'video.error.tooManyReferences') {
        toast.warning(t('video.error.tooManyReferences', { max: MAX_STORED_VIDEO_REFERENCES }))
      } else if (message.startsWith('video.error.')) {
        toast.warning(t(message))
      } else {
        toast.error(message || t('mediaHandoff.sourceUnavailable'))
      }
      return false
    } finally {
      if (!leaseHandedToStore) {
        release()
        options.releaseLease?.()
      }
    }
  }

  const sendToArena = async (
    source: MediaHandoffSource,
    options: { releaseLease?: () => void; skipNavigate?: boolean } = {},
  ): Promise<boolean> => {
    const arenaSession = useArenaSession()
    const release = pauseImageStorageGc()
    let leaseHandedToStore = false
    try {
      const resolved = await resolveAndPersistSource(source)
      if (!resolved) {
        toast.error(t('mediaHandoff.sourceUnavailable'))
        return false
      }

      const combinedRelease = () => {
        release()
        options.releaseLease?.()
      }
      leaseHandedToStore = true
      const saved = await arenaSession.addAssetImage(resolved.assetId, combinedRelease)
      if (!saved) {
        toast.error(t('mediaHandoff.targetSaveFailed'))
        return false
      }

      toast.success(t('mediaHandoff.sentToArena'))
      await navigateTo('/arena', options.skipNavigate)
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      toast.error(message.startsWith('arena.') ? t(message) : (message || t('mediaHandoff.sourceUnavailable')))
      return false
    } finally {
      if (!leaseHandedToStore) {
        release()
        options.releaseLease?.()
      }
    }
  }

  const sendTo = async (
    target: MediaHandoffTarget,
    source: MediaHandoffSource,
    options: VideoHandoffOptions = {},
  ): Promise<boolean> => {
    if (handingOff.value) {
      options.releaseLease?.()
      return false
    }
    handingOff.value = true
    try {
      switch (target) {
        case 'i2i':
          return await sendToImage2Image(source, options)
        case 'multiimage':
          return await sendToMultiImage(source, options)
        case 'video-first':
          return await sendToVideo(source, 'first_frame', options)
        case 'video-last':
          return await sendToVideo(source, 'last_frame', options)
        case 'video-reference':
          return await sendToVideo(source, 'reference_image', options)
        case 'arena':
          return await sendToArena(source, options)
      }
    } finally {
      handingOff.value = false
    }
  }

  return {
    handingOff,
    sendTo,
    sendToImage2Image,
    sendToMultiImage,
    sendToVideo,
    sendToArena,
    isVideoDisabled: isVideoExtension,
  }
}
