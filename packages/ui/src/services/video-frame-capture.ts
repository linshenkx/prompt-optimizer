import {
  ALL_FORMATS,
  BlobSource,
  Input,
  VideoSampleSink,
} from 'mediabunny'
import type { IImageStorageService } from '@prompt-optimizer/core'
import {
  pauseImageStorageGc,
  queueImageStorageMaintenance,
} from '../stores/session/imageStorageMaintenance'
import { persistImagePayloadAsAssetId } from '../utils/image-asset-storage'
import { fetchReferenceVideoFile } from './video-prompt-from-reference'

export type VideoFrameTarget = 'first' | 'last' | 'current'

export interface CapturedVideoFrame {
  b64: string
  mimeType: string
  timestamp: number
  width: number
  height: number
  duration: number
}

export interface PersistedVideoFrame extends CapturedVideoFrame {
  assetId: string
  release: () => void
}

export interface CaptureVideoFrameOptions {
  target: VideoFrameTarget
  videoElement?: HTMLVideoElement | null
  currentTime?: number
  maxDimension?: number
  mimeType?: 'image/jpeg' | 'image/png'
  quality?: number
  onCancelRegister?: (cancel: () => Promise<void>) => void
}

export const LAST_FRAME_OFFSET_SECONDS = 0.1
export const DEFAULT_CAPTURE_MAX_DIMENSION = 2048
const DEFAULT_JPEG_QUALITY = 0.92

export function resolveVideoFrameTimestamp(
  target: VideoFrameTarget,
  duration: number,
  currentTime = 0,
): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0
  if (target === 'first') return 0
  if (target === 'last') {
    return Number(Math.max(0, duration - LAST_FRAME_OFFSET_SECONDS).toFixed(3))
  }
  const raw = Number.isFinite(currentTime) ? currentTime : 0
  const maxSafe = Math.max(0, duration - 0.05)
  return Number(Math.min(Math.max(0, raw), maxSafe).toFixed(3))
}

export function isCorsOrSecurityError(error: unknown): boolean {
  if (!error) return false
  if (typeof error === 'object') {
    const maybe = error as { name?: unknown; message?: unknown; cause?: unknown }
    if (maybe.name === 'SecurityError') return true
    const message = typeof maybe.message === 'string' ? maybe.message : ''
    if (
      message === 'video.reverse.urlCorsBlocked' ||
      message === 'video.handoff.corsBlocked' ||
      /tainted|cross-origin|cors|failed to fetch/i.test(message)
    ) {
      return true
    }
    if (maybe.cause && maybe.cause !== error) {
      return isCorsOrSecurityError(maybe.cause)
    }
  }
  return false
}

const computeScaledDimensions = (
  sourceWidth: number,
  sourceHeight: number,
  maxDimension: number,
) => {
  const safeW = Math.max(1, sourceWidth || 1)
  const safeH = Math.max(1, sourceHeight || 1)
  const scale = Math.min(1, maxDimension / Math.max(safeW, safeH))
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  }
}

const canvasToFramePayload = (
  canvas: HTMLCanvasElement,
  mimeType: 'image/jpeg' | 'image/png',
  quality: number,
): { b64: string; mimeType: string } => {
  let dataUrl: string
  try {
    dataUrl = mimeType === 'image/png'
      ? canvas.toDataURL('image/png')
      : canvas.toDataURL('image/jpeg', quality)
  } catch (cause) {
    if (isCorsOrSecurityError(cause)) {
      throw new Error('video.reverse.urlCorsBlocked', { cause })
    }
    throw cause
  }
  const commaIndex = dataUrl.indexOf(',')
  if (commaIndex < 0) {
    throw new Error('video.reverse.noFramesExtracted')
  }
  return {
    b64: dataUrl.slice(commaIndex + 1),
    mimeType,
  }
}

export function captureFrameFromVideoElement(
  videoEl: HTMLVideoElement,
  options?: Pick<CaptureVideoFrameOptions, 'maxDimension' | 'mimeType' | 'quality'>,
): CapturedVideoFrame {
  if (!videoEl || videoEl.readyState < 2 || !videoEl.videoWidth || !videoEl.videoHeight) {
    throw new Error('video.reverse.noFramesExtracted')
  }
  const maxDimension = options?.maxDimension ?? DEFAULT_CAPTURE_MAX_DIMENSION
  const mimeType = options?.mimeType ?? 'image/jpeg'
  const quality = options?.quality ?? DEFAULT_JPEG_QUALITY
  const { width, height } = computeScaledDimensions(
    videoEl.videoWidth,
    videoEl.videoHeight,
    maxDimension,
  )
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) {
    throw new Error('video.reverse.noFramesExtracted')
  }
  ctx.drawImage(videoEl, 0, 0, width, height)
  const payload = canvasToFramePayload(canvas, mimeType, quality)
  const duration = Number.isFinite(videoEl.duration) ? videoEl.duration : 0
  const timestamp = Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : 0
  return {
    ...payload,
    timestamp,
    width,
    height,
    duration,
  }
}

export async function captureVideoFrameFromFile(
  file: File,
  options: CaptureVideoFrameOptions,
): Promise<CapturedVideoFrame> {
  if (typeof VideoDecoder === 'undefined') {
    throw new Error('video.reverse.webcodecsUnavailable')
  }
  const maxDimension = options.maxDimension ?? DEFAULT_CAPTURE_MAX_DIMENSION
  const mimeType = options.mimeType ?? 'image/jpeg'
  const quality = options.quality ?? DEFAULT_JPEG_QUALITY

  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS })
  options.onCancelRegister?.(async () => {
    input.dispose()
  })
  try {
    const videoTrack = await input.getPrimaryVideoTrack()
    if (!videoTrack) {
      throw new Error('video.reverse.noVideoTrack')
    }
    let rawDuration = await videoTrack.computeDuration()
    if (!Number.isFinite(rawDuration) || rawDuration <= 0) {
      rawDuration = await input.computeDuration()
    }
    if (!Number.isFinite(rawDuration) || rawDuration <= 0) {
      throw new Error('video.reverse.noVideoTrack')
    }

    const currentTime = options.currentTime ?? options.videoElement?.currentTime ?? 0
    const timestamp = resolveVideoFrameTimestamp(options.target, rawDuration, currentTime)

    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('video.reverse.noFramesExtracted')
    }

    const sink = new VideoSampleSink(videoTrack)
    for await (const sample of sink.samplesAtTimestamps([timestamp])) {
      if (!sample) continue
      try {
        const sourceWidth = Math.max(1, sample.displayWidth || sample.codedWidth || 1)
        const sourceHeight = Math.max(1, sample.displayHeight || sample.codedHeight || 1)
        const { width, height } = computeScaledDimensions(sourceWidth, sourceHeight, maxDimension)
        canvas.width = width
        canvas.height = height
        sample.draw(ctx, 0, 0, width, height)
        const payload = canvasToFramePayload(canvas, mimeType, quality)
        return {
          ...payload,
          timestamp: Number.isFinite(sample.timestamp) ? sample.timestamp : timestamp,
          width,
          height,
          duration: rawDuration,
        }
      } finally {
        sample.close()
      }
    }

    throw new Error('video.reverse.noFramesExtracted')
  } finally {
    input.dispose()
  }
}

export async function captureVideoFrame(
  videoUrl: string,
  options: CaptureVideoFrameOptions,
): Promise<CapturedVideoFrame> {
  if (!videoUrl?.trim()) {
    throw new Error('video.reverse.urlFetchFailed')
  }
  const canTryElementFallback = options.target === 'current' && !!options.videoElement
  let file: File
  try {
    file = await fetchReferenceVideoFile(videoUrl, {
      onCancelRegister: options.onCancelRegister,
    })
  } catch (error) {
    if (isCorsOrSecurityError(error)) {
      throw new Error('video.reverse.urlCorsBlocked', { cause: error })
    }
    if (canTryElementFallback) {
      return captureFrameFromVideoElement(options.videoElement!, options)
    }
    throw error
  }

  if (typeof VideoDecoder === 'undefined') {
    if (canTryElementFallback) {
      return captureFrameFromVideoElement(options.videoElement!, options)
    }
    throw new Error('video.reverse.webcodecsUnavailable')
  }

  return captureVideoFrameFromFile(file, options)
}

export async function captureAndPersistVideoFrame(
  videoUrl: string,
  storageService: IImageStorageService | null | undefined,
  options: CaptureVideoFrameOptions & { metadata?: { prompt?: string; modelId?: string; configId?: string } },
): Promise<PersistedVideoFrame> {
  if (!storageService) {
    throw new Error('video.error.missingImage')
  }
  const frame = await captureVideoFrame(videoUrl, options)
  const release = pauseImageStorageGc()
  try {
    const assetId = await queueImageStorageMaintenance(async () =>
      persistImagePayloadAsAssetId({
        payload: { b64: frame.b64, mimeType: frame.mimeType },
        storageService,
        sourceType: 'generated',
        metadata: options.metadata,
      }),
    )
    if (!assetId) {
      throw new Error('video.reverse.noFramesExtracted')
    }
    return {
      ...frame,
      assetId,
      release,
    }
  } catch (error) {
    release()
    throw error
  }
}
