import type {
  VideoCapabilities,
  VideoModelSpec,
  VideoParamDefinition,
  VideoParams,
  VideoProviderSpec,
} from './types'

export const videoDurationRange = (min: number, max: number, defaultValue: number): VideoParamDefinition =>
  ({ key: 'duration', labelKey: 'video.duration', kind: 'int-range', min, max, step: 1, defaultValue })

export const videoChooseParam = (
  key: string,
  options: readonly (string | number)[],
  defaultValue = options[0],
): VideoParamDefinition =>
  ({ key, labelKey: 'video.' + key, kind: 'enum', options, defaultValue })

export const videoToggleParam = (key: string): VideoParamDefinition =>
  ({ key, labelKey: 'video.' + key, kind: 'boolean', defaultValue: false })

export const VIDEO_STANDARD_RATIOS = ['16:9', '9:16', '1:1', '4:3', '3:4', '21:9'] as const
export const VIDEO_ADAPTIVE_RATIOS = [...VIDEO_STANDARD_RATIOS, 'adaptive'] as const

export const fullVideoCapabilities = (
  maxReferenceImages: number,
  supportsCancel: boolean,
): VideoCapabilities =>
  ({ text2video: true, firstFrame: true, firstLastFrame: true, maxReferenceImages, supportsCancel })

export const concreteRatioResolver = (defs: readonly VideoParamDefinition[]) =>
  (_draft: VideoParams, { mode }: Parameters<NonNullable<VideoModelSpec['resolveParams']>>[1]) =>
    mode === 'text2video' ? defs.map(def => def.key === 'ratio' ? videoChooseParam('ratio', VIDEO_STANDARD_RATIOS) : def) : defs

export function isOfficialUrlForSpec(
  spec: Pick<VideoProviderSpec, 'defaultBaseURL' | 'acceptedOfficialBaseURLs'>,
  baseURL: string,
): boolean {
  const url = baseURL.trim().replace(/\/+$/, '')
  if (!url) return false
  if (url === spec.defaultBaseURL.replace(/\/+$/, '')) return true
  return Boolean(spec.acceptedOfficialBaseURLs?.some(candidate => candidate.replace(/\/+$/, '') === url))
}

export const NOOP_VIDEO_PRICING: VideoModelSpec['pricing'] = {
  estimate: () => null,
}

const ARK_PIXELS: Record<string, Record<string, number>> = {
  '480p': { '16:9': 864 * 496, '9:16': 496 * 864, '4:3': 752 * 560, '3:4': 560 * 752, '1:1': 640 * 640, '21:9': 992 * 432 },
  '720p': { '16:9': 1280 * 720, '9:16': 720 * 1280, '4:3': 1112 * 834, '3:4': 834 * 1112, '1:1': 960 * 960, '21:9': 1470 * 630 },
  '1080p': { '16:9': 1920 * 1080, '9:16': 1080 * 1920, '4:3': 1664 * 1248, '3:4': 1248 * 1664, '1:1': 1440 * 1440, '21:9': 2208 * 946 },
}

export const videoUsageCost = (outputTokens: number, rate: number) => outputTokens * rate / 1_000_000

export function estimateVideoCost(params: VideoParams, rate = 37) {
  const pixels = ARK_PIXELS[String(params.resolution)]
  return videoUsageCost((pixels?.[String(params.ratio)] ?? pixels?.['16:9'] ?? 0) * 24 * Number(params.duration) / 1024, rate)
}
