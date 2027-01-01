import { IMAGE_ERROR_CODES } from '../../../constants/error-codes'
import {
  FAL_QUEUE_BASE_URL,
  fetchFalQueueResult,
  normalizeFalEndpointId,
  queryFalQueueStatus,
  submitFalQueueTask,
} from '../../fal/queue'
import { ImageError } from '../errors'
import type {
  ImageModel,
  ImageModelConfig,
  ImageParameterDefinition,
  ImageProvider,
  ImageRequest,
  ImageResult,
} from '../types'
import { AbstractImageProviderAdapter } from './abstract-adapter'

const FAL_IMAGE_SIZES = [
  'square_hd',
  'square',
  'portrait_4_3',
  'portrait_16_9',
  'landscape_4_3',
  'landscape_16_9',
] as const

const FAL_IMAGE_PARAMS: readonly ImageParameterDefinition[] = [
  {
    name: 'image_size',
    labelKey: 'params.imageSize.label',
    descriptionKey: 'params.imageSize.description',
    type: 'string',
    defaultValue: 'landscape_4_3',
    allowedValues: [...FAL_IMAGE_SIZES],
  },
  {
    name: 'num_inference_steps',
    labelKey: 'params.steps.label',
    descriptionKey: 'params.steps.description',
    type: 'integer',
    defaultValue: 28,
    minValue: 1,
    maxValue: 50,
    step: 1,
  },
  {
    name: 'guidance_scale',
    labelKey: 'params.guidance.label',
    descriptionKey: 'params.guidance.description',
    type: 'number',
    defaultValue: 3.5,
    minValue: 1,
    maxValue: 20,
    step: 0.5,
  },
  {
    name: 'seed',
    labelKey: 'params.seed.label',
    descriptionKey: 'params.seed.description',
    type: 'integer',
    minValue: 0,
    maxValue: 2147483647,
  },
]

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export class FalImageAdapter extends AbstractImageProviderAdapter {
  constructor(
    private readonly send: typeof fetch = (...args) => fetch(...args),
    private readonly pollIntervalMs = 1500,
    private readonly maxWaitMs = 120_000,
  ) {
    super()
  }

  getProvider(): ImageProvider {
    return {
      id: 'fal',
      name: 'fal.ai',
      description: 'fal.ai generative media queue (FLUX and custom fal endpoints)',
      requiresApiKey: true,
      defaultBaseURL: FAL_QUEUE_BASE_URL,
      supportsDynamicModels: false,
      apiKeyUrl: 'https://fal.ai/dashboard/keys',
      connectionSchema: {
        required: ['apiKey'],
        optional: ['baseURL'],
        fieldTypes: {
          apiKey: 'string',
          baseURL: 'string',
        },
      },
    }
  }

  getModels(): ImageModel[] {
    return [
      {
        id: 'fal-ai/flux-pro/v1.1',
        name: 'FLUX 1.1 Pro',
        description: 'Black Forest Labs FLUX 1.1 Pro high-precision image generation via fal.ai',
        providerId: 'fal',
        capabilities: { text2image: true, image2image: false, multiImage: false },
        parameterDefinitions: this.getParameterDefinitions('fal-ai/flux-pro/v1.1'),
        defaultParameterValues: this.getDefaultParameterValues('fal-ai/flux-pro/v1.1'),
      },
      {
        id: 'fal-ai/flux/dev',
        name: 'FLUX.1 Dev',
        description: 'Black Forest Labs FLUX.1 Dev image generation and image-to-image via fal.ai',
        providerId: 'fal',
        capabilities: { text2image: true, image2image: true, multiImage: false },
        parameterDefinitions: this.getParameterDefinitions('fal-ai/flux/dev'),
        defaultParameterValues: this.getDefaultParameterValues('fal-ai/flux/dev'),
      },
      {
        id: 'fal-ai/flux/schnell',
        name: 'FLUX.1 Schnell',
        description: 'Fast 4-step FLUX.1 Schnell image generation via fal.ai',
        providerId: 'fal',
        capabilities: { text2image: true, image2image: false, multiImage: false },
        parameterDefinitions: this.getParameterDefinitions('fal-ai/flux/schnell'),
        defaultParameterValues: this.getDefaultParameterValues('fal-ai/flux/schnell'),
      },
      {
        id: 'fal-ai/flux-pro/kontext',
        name: 'FLUX Kontext Pro',
        description: 'FLUX Kontext Pro context-aware image editing and generation via fal.ai',
        providerId: 'fal',
        capabilities: { text2image: true, image2image: true, multiImage: false },
        parameterDefinitions: this.getParameterDefinitions('fal-ai/flux-pro/kontext'),
        defaultParameterValues: this.getDefaultParameterValues('fal-ai/flux-pro/kontext'),
      },
    ]
  }

  protected getTestImageRequest(testType: 'text2image' | 'image2image'): Omit<ImageRequest, 'configId'> {
    if (testType === 'text2image') {
      return { prompt: 'a simple red flower', count: 1 }
    }
    if (testType === 'image2image') {
      return {
        prompt: 'make this image more colorful',
        inputImage: {
          b64: AbstractImageProviderAdapter.TEST_IMAGE_BASE64.split(',')[1],
          mimeType: 'image/png',
        },
        count: 1,
      }
    }
    throw new ImageError(IMAGE_ERROR_CODES.UNSUPPORTED_TEST_TYPE, undefined, { testType })
  }

  protected getParameterDefinitions(_modelId: string): readonly ImageParameterDefinition[] {
    return FAL_IMAGE_PARAMS.map(param => ({ ...param }))
  }

  protected getDefaultParameterValues(_modelId: string): Record<string, unknown> {
    return {}
  }

  protected async doGenerate(request: ImageRequest, config: ImageModelConfig): Promise<ImageResult> {
    const apiKey = String(config.connectionConfig?.apiKey ?? '').trim()
    const baseURL = String(config.connectionConfig?.baseURL ?? '').trim() || FAL_QUEUE_BASE_URL

    let endpointId: string
    try {
      endpointId = normalizeFalEndpointId(config.modelId)
    } catch {
      throw new ImageError(IMAGE_ERROR_CODES.GENERATION_FAILED, `Invalid fal.ai model endpoint: ${config.modelId}`)
    }

    const overrides: Record<string, unknown> = {
      ...config.paramOverrides,
      ...request.paramOverrides,
    }
    delete overrides.n
    delete overrides.batch_size
    delete overrides.num_images

    const inputImages = Array.isArray(request.inputImages) && request.inputImages.length > 0
      ? request.inputImages
      : request.inputImage ? [request.inputImage] : []

    const payload: Record<string, unknown> = {
      prompt: request.prompt,
      num_images: 1,
      ...overrides,
    }

    if (inputImages.length === 1 && inputImages[0].b64) {
      const mime = inputImages[0].mimeType || 'image/png'
      payload.image_url = `data:${mime};base64,${inputImages[0].b64}`
    } else if (inputImages.length > 1) {
      payload.image_urls = inputImages
        .filter(img => Boolean(img.b64))
        .map(img => `data:${img.mimeType || 'image/png'};base64,${img.b64}`)
    }

    try {
      const submitted = await submitFalQueueTask(this.send, { apiKey, baseURL }, endpointId, payload)
      const requestId = submitted?.request_id
      if (!requestId) {
        throw new ImageError(IMAGE_ERROR_CODES.INVALID_RESPONSE_FORMAT)
      }

      const deadline = Date.now() + this.maxWaitMs
      while (true) {
        const statusResp = await queryFalQueueStatus(this.send, { apiKey, baseURL }, endpointId, requestId)
        const status = String(statusResp?.status ?? '').toUpperCase()
        if (status === 'COMPLETED' || status === 'SUCCEEDED') {
          break
        }
        if (status === 'FAILED' || status === 'ERROR' || status === 'CANCELLED' || status === 'CANCELED') {
          const msg = statusResp?.error || statusResp?.detail || `fal.ai image job ${status.toLowerCase()}`
          throw new ImageError(IMAGE_ERROR_CODES.GENERATION_FAILED, String(msg))
        }
        if (Date.now() >= deadline) {
          throw new ImageError(IMAGE_ERROR_CODES.GENERATION_FAILED, 'fal.ai image generation timed out')
        }
        await sleep(this.pollIntervalMs)
      }

      const result = await fetchFalQueueResult(this.send, { apiKey, baseURL }, endpointId, requestId)
      const rawImages = Array.isArray(result?.images)
        ? result.images
        : result?.image ? [result.image] : []

      const images = rawImages
        .filter((img: any) => typeof img?.url === 'string' && img.url)
        .map((img: any) => ({
          url: img.url as string,
          mimeType: typeof img.content_type === 'string' ? img.content_type : 'image/png',
        }))

      if (images.length === 0) {
        throw new ImageError(IMAGE_ERROR_CODES.INVALID_RESPONSE_FORMAT)
      }

      return {
        images,
        metadata: {
          providerId: 'fal',
          modelId: config.modelId,
          configId: config.id,
          seed: result?.seed,
        },
      }
    } catch (error) {
      if (error instanceof ImageError) throw error
      throw new ImageError(
        IMAGE_ERROR_CODES.GENERATION_FAILED,
        error instanceof Error ? error.message : String(error),
      )
    }
  }
}
