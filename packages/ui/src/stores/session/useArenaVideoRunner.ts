import {
  arenaFingerprint,
  checkVideoInputCompatibility,
  describeRuntimeVideoModel,
  resolveVideoConfigModel,
  resolveVideoModelSpec,
  resolveVideoParams,
  videoWireModel,
  type ArenaContestant,
  type ArenaResult,
  type ImageInputRef,
  type VideoCapabilityMode,
  type VideoModelSpec,
  type VideoParams,
  type VideoReference,
  type VideoService,
} from '@prompt-optimizer/core'
import type { AppServices } from '../../types/services'
import { captureAndPersistVideoFrame } from '../../services/video-frame-capture'
import { getVideoService, isVideoExtension } from './useVideoCreateSession'

const POLL_DELAYS_MS = [4000, 6000, 8000, 10000] as const

export function extractVideoParamOverrides(overrides?: Record<string, unknown>): VideoParams {
  if (!overrides) return {}
  const params: VideoParams = {}
  for (const [key, value] of Object.entries(overrides)) {
    if (key.startsWith('__')) continue
    if (typeof value === 'string' || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value))) {
      params[key] = value
    }
  }
  return params
}

/**
 * Maps shared Arena input images to the video capability mode & roles best supported
 * by the target video model specification.
 */
export function resolveArenaVideoInputPlan(
  spec: Pick<VideoModelSpec, 'capabilities'>,
  imageCount: number,
  preferredMode?: 'frames' | 'references',
): { mode: VideoCapabilityMode; roles: Array<'first_frame' | 'last_frame' | 'reference_image'> } | null {
  if (imageCount <= 0) {
    return spec.capabilities.text2video ? { mode: 'text2video', roles: [] } : null
  }
  const canUseReferences = spec.capabilities.maxReferenceImages >= imageCount
  const canUseFrames =
    spec.capabilities.firstFrame &&
    (imageCount === 1 || (imageCount === 2 && spec.capabilities.firstLastFrame))

  if (preferredMode === 'references' && canUseReferences) {
    return { mode: 'references', roles: Array.from({ length: imageCount }, () => 'reference_image' as const) }
  }
  if (canUseFrames) {
    return {
      mode: 'frames',
      roles: imageCount === 1 ? ['first_frame'] : ['first_frame', 'last_frame'],
    }
  }
  if (canUseReferences) {
    return { mode: 'references', roles: Array.from({ length: imageCount }, () => 'reference_image' as const) }
  }
  return null
}

export function isVideoContestantCompatible(
  spec: Pick<VideoModelSpec, 'capabilities'> | null | undefined,
  imageCount: number,
  paramOverrides?: Record<string, unknown>,
): boolean {
  if (!spec) return false
  const preferred = paramOverrides?.__inputMode === 'references' ? 'references'
    : paramOverrides?.__inputMode === 'frames' ? 'frames' : undefined
  return resolveArenaVideoInputPlan(spec, imageCount, preferred) !== null
}

export function mapArenaImagesToVideoReferences(
  spec: Pick<VideoModelSpec, 'capabilities'>,
  inputs: ImageInputRef[],
  paramOverrides?: Record<string, unknown>,
): { mode: VideoCapabilityMode; references: VideoReference[] } {
  const preferred = paramOverrides?.__inputMode === 'references' ? 'references'
    : paramOverrides?.__inputMode === 'frames' ? 'frames' : undefined
  const plan = resolveArenaVideoInputPlan(spec, inputs.length, preferred)
  if (!plan) throw new Error('arena.incompatible')
  const references: VideoReference[] = inputs.map((img, idx) => ({
    role: plan.roles[idx],
    url: `data:${img.mimeType || 'image/png'};base64,${img.b64}`,
  }))
  return { mode: plan.mode, references }
}

const waitAbortable = (ms: number, signal: AbortSignal): Promise<boolean> =>
  new Promise((resolve) => {
    if (signal.aborted) { resolve(false); return }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve(true)
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      resolve(false)
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })

async function persistCoverFrameBestEffort(
  live: ArenaResult,
  services: AppServices,
  registerGcLease: (release: () => void) => void,
) {
  const video = live.video
  if (!video?.videoUrl || video.coverImage || !services.imageStorageService) return
  try {
    const captured = await captureAndPersistVideoFrame(video.videoUrl, services.imageStorageService, {
      target: 'first',
      maxDimension: 1280,
      mimeType: 'image/jpeg',
      quality: 0.88,
      metadata: {
        prompt: live.prompt,
        modelId: video.modelId || live.model.modelId,
        configId: video.configId || live.model.configKey,
      },
    })
    registerGcLease(captured.release)
    if (live.video) {
      live.video.coverImage = { _type: 'image-ref', id: captured.assetId }
    }
  } catch {
    // CORS or headless test environments may block frame decoding; keep playable video intact.
  }
}

export interface ExecuteArenaVideoRunOptions {
  live: ArenaResult
  model: ArenaContestant
  inputs: ImageInputRef[]
  services: AppServices
  signal: AbortSignal
  isCurrent: () => boolean
  persistSnapshot: () => Promise<boolean>
  registerGcLease: (release: () => void) => void
  videoServiceOverride?: VideoService
  pollDelaysMs?: readonly number[]
}

export async function executeArenaVideoRun(options: ExecuteArenaVideoRunOptions): Promise<void> {
  const {
    live,
    model,
    inputs,
    services,
    signal,
    isCurrent,
    persistSnapshot,
    registerGcLease,
    videoServiceOverride,
    pollDelaysMs = POLL_DELAYS_MS,
  } = options

  if (isVideoExtension()) throw new Error('video.error.unavailable')
  const videoService = videoServiceOverride ?? getVideoService()
  const saved = await videoService.getConfig(model.configKey)
  if (!isCurrent()) return
  if (!saved.enabled) throw new Error('arena.unavailable')

  const resolvedConfig = model.modelId && model.modelId !== saved.modelId
    ? resolveVideoConfigModel(saved, model.modelId)
    : saved
  if (!resolvedConfig) throw new Error('arena.unavailable')

  const spec = resolveVideoModelSpec(resolvedConfig.providerId, resolvedConfig.modelId)
  if (!spec) throw new Error('arena.unavailable')

  const { mode, references } = mapArenaImagesToVideoReferences(spec, inputs, model.paramOverrides)
  const compatibility = checkVideoInputCompatibility(spec, mode, references)
  if (!compatibility.compatible) throw new Error(compatibility.reasonKey)

  const draftParams = extractVideoParamOverrides(model.paramOverrides)
  const { params } = resolveVideoParams(spec, draftParams, { mode, images: references })
  const wireModel = videoWireModel(resolvedConfig)
  const estimate = resolvedConfig.customModel
    ? null
    : spec.pricing.estimate(params, { mode, images: references, baseURL: resolvedConfig.baseURL })

  live.effective = describeRuntimeVideoModel({
    providerId: resolvedConfig.providerId,
    modelId: resolvedConfig.modelId,
    wireModel,
    baseURL: resolvedConfig.baseURL,
    params,
  })
  live.fingerprint = arenaFingerprint(live.prompt, live.inputs, model, live.effective)

  live.video = {
    status: 'submitting',
    configId: resolvedConfig.id,
    providerId: resolvedConfig.providerId,
    modelId: resolvedConfig.modelId,
    ...(resolvedConfig.modelId !== saved.modelId ? { configModelId: saved.modelId } : {}),
    wireModel,
    baseURL: resolvedConfig.baseURL,
    capabilityMode: mode,
    params,
    cost: estimate,
    submittedAt: Date.now(),
  }

  const taskId = await videoService.create({
    model: wireModel,
    modelId: resolvedConfig.modelId,
    ...(resolvedConfig.modelId !== saved.modelId ? { configModelId: saved.modelId } : {}),
    providerId: resolvedConfig.providerId,
    capabilityMode: mode,
    configId: resolvedConfig.id,
    baseURL: resolvedConfig.baseURL,
    prompt: live.prompt,
    params,
    references,
  }, signal)

  if (!isCurrent()) return
  live.video.taskId = taskId
  live.video.status = 'queued'
  await persistSnapshot()

  const identity = {
    providerId: resolvedConfig.providerId,
    modelId: resolvedConfig.modelId,
    ...(resolvedConfig.modelId !== saved.modelId ? { configModelId: saved.modelId } : {}),
    model: wireModel,
  }

  let attempt = 0
  while (isCurrent()) {
    const delay = pollDelaysMs[Math.min(attempt, pollDelaysMs.length - 1)] ?? 4000
    attempt += 1
    if (delay > 0) {
      const waited = await waitAbortable(delay, signal)
      if (!waited || !isCurrent()) return
    }

    const task = await videoService.query(taskId, resolvedConfig.id, resolvedConfig.baseURL, identity)
    if (!isCurrent()) return

    live.video.status = task.status
    if (task.videoUrl) live.video.videoUrl = task.videoUrl
    if (task.expiresAt !== undefined) live.video.expiresAt = task.expiresAt
    if (task.usage) {
      live.video.usage = { ...live.video.usage, ...task.usage }
      if (!resolvedConfig.customModel) {
        const actual = spec.pricing.actual?.(live.video.usage, params, {
          mode, images: references, baseURL: resolvedConfig.baseURL,
        })
        if (actual) live.video.cost = actual
      }
    }

    if (task.status === 'succeeded') {
      live.completedAt = Date.now()
      await persistCoverFrameBestEffort(live, services, registerGcLease)
      if (!isCurrent()) return
      live.status = 'success'
      return
    }
    if (task.status === 'cancelled') {
      live.completedAt = Date.now()
      live.status = 'cancelled'
      return
    }
    if (task.status === 'failed' || task.status === 'expired') {
      live.completedAt = Date.now()
      throw new Error(task.error || (task.status === 'expired' ? 'video.status.expired' : 'video.status.failed'))
    }
  }
}

export async function refreshArenaVideoResult(
  live: ArenaResult,
  services: AppServices,
  registerGcLease: (release: () => void) => void,
  videoServiceOverride?: VideoService,
): Promise<boolean> {
  if (isVideoExtension() || !live.video?.taskId || !live.video.providerId || !live.video.modelId) return false
  const videoService = videoServiceOverride ?? getVideoService()
  const video = live.video
  const identity = {
    providerId: video.providerId!,
    modelId: video.modelId!,
    ...(video.configModelId ? { configModelId: video.configModelId } : {}),
    ...(video.wireModel ? { model: video.wireModel } : {}),
  }
  const task = await videoService.query(video.taskId!, video.configId, video.baseURL, identity)
  video.status = task.status
  if (task.videoUrl) video.videoUrl = task.videoUrl
  if (task.expiresAt !== undefined) video.expiresAt = task.expiresAt
  if (task.usage) {
    video.usage = { ...video.usage, ...task.usage }
    const spec = resolveVideoModelSpec(video.providerId!, video.modelId!)
    if (spec && video.baseURL && video.wireModel === video.modelId && video.params) {
      const actual = spec.pricing.actual?.(video.usage, video.params, {
        mode: video.capabilityMode ?? 'text2video',
        images: [],
        baseURL: video.baseURL,
      })
      if (actual) video.cost = actual
    }
  }

  if (task.status === 'succeeded') {
    live.error = undefined
    live.status = 'success'
    if (live.completedAt === undefined) live.completedAt = Date.now()
    await persistCoverFrameBestEffort(live, services, registerGcLease)
  } else if (task.status === 'cancelled') {
    live.status = 'cancelled'
    if (live.completedAt === undefined) live.completedAt = Date.now()
  } else if (task.status === 'failed' || task.status === 'expired') {
    live.status = 'error'
    live.error = task.error || (task.status === 'expired' ? 'video.status.expired' : 'video.status.failed')
    if (live.completedAt === undefined) live.completedAt = Date.now()
  }
  return true
}

export async function cancelArenaVideoTask(
  live: ArenaResult,
  videoServiceOverride?: VideoService,
): Promise<boolean> {
  if (isVideoExtension() || !live.video?.taskId || !live.video.providerId || !live.video.modelId) return false
  const spec = resolveVideoModelSpec(live.video.providerId, live.video.modelId)
  if (!spec?.capabilities.supportsCancel) return false
  const videoService = videoServiceOverride ?? getVideoService()
  await videoService.cancel(live.video.taskId, live.video.configId, live.video.baseURL, {
    providerId: live.video.providerId,
    modelId: live.video.modelId,
    ...(live.video.configModelId ? { configModelId: live.video.configModelId } : {}),
    ...(live.video.wireModel ? { model: live.video.wireModel } : {}),
  })
  live.video.status = 'cancelled'
  return true
}
