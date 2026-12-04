import { AbstractImageProviderAdapter } from './abstract-adapter'
import { ImageError } from '../errors'
import type {
  ImageProvider,
  ImageModel,
  ImageRequest,
  ImageResult,
  ImageModelConfig,
  ImageParameterDefinition
} from '../types'
import { IMAGE_ERROR_CODES } from '../../../constants/error-codes'

const SEEDREAM_55_MODEL_ID = 'doubao-seedream-5-5-261028'
const SEEDREAM_50_PRO_MODEL_ID = 'doubao-seedream-5-0-pro-260628'
const SEEDREAM_50_FLASH_MODEL_ID = 'doubao-seedream-5-0-flash-260915'

const SEEDREAM_5X_SIZE_VALUES = ['1K', '1.5K', '2K', '2048x2048'] as const
const SEEDREAM_OUTPUT_FORMAT_VALUES = ['png', 'jpeg'] as const
const SEEDREAM_BACKGROUND_VALUES = ['auto', 'opaque', 'transparent'] as const

type SeedreamModelSpec = {
  id: string
  name: string
  description: string
  capabilities: ImageModel['capabilities']
  parameterDefinitions: readonly ImageParameterDefinition[]
  defaultParameterValues: Record<string, unknown>
}

const SEEDREAM_5X_COMMON_PARAMETER_DEFINITIONS: readonly ImageParameterDefinition[] = [
  {
    name: 'size',
    labelKey: 'params.size.label',
    descriptionKey: 'params.size.description',
    type: 'string',
    defaultValue: '2K',
    allowedValues: [...SEEDREAM_5X_SIZE_VALUES]
  },
  {
    name: 'output_format',
    labelKey: 'params.outputFormat.label',
    descriptionKey: 'params.outputFormat.description',
    type: 'string',
    defaultValue: 'png',
    allowedValues: [...SEEDREAM_OUTPUT_FORMAT_VALUES]
  },
  {
    name: 'watermark',
    labelKey: 'params.watermark.label',
    descriptionKey: 'params.watermark.description',
    type: 'boolean',
    defaultValue: false
  }
] as const

const SEEDREAM_5X_DEFAULT_PARAMETER_VALUES: Record<string, unknown> = {
  size: '2K',
  watermark: false
}

const SEEDREAM_MODEL_SPECS: readonly SeedreamModelSpec[] = [
  {
    id: SEEDREAM_55_MODEL_ID,
    name: 'Doubao Seedream 5.5',
    description: 'Doubao Seedream 5.5 flagship image generation and editing model with native transparent background support',
    capabilities: {
      text2image: true,
      image2image: true,
      multiImage: true
    },
    parameterDefinitions: [
      SEEDREAM_5X_COMMON_PARAMETER_DEFINITIONS[0],
      SEEDREAM_5X_COMMON_PARAMETER_DEFINITIONS[1],
      {
        name: 'background',
        labelKey: 'params.background.label',
        descriptionKey: 'params.background.description',
        type: 'string',
        defaultValue: 'auto',
        allowedValues: [...SEEDREAM_BACKGROUND_VALUES]
      },
      SEEDREAM_5X_COMMON_PARAMETER_DEFINITIONS[2]
    ],
    defaultParameterValues: { ...SEEDREAM_5X_DEFAULT_PARAMETER_VALUES }
  },
  {
    id: SEEDREAM_50_PRO_MODEL_ID,
    name: 'Doubao Seedream 5.0 Pro',
    description: 'Doubao Seedream 5.0 Pro high-precision image generation and editing model',
    capabilities: {
      text2image: true,
      image2image: true,
      multiImage: true
    },
    parameterDefinitions: [...SEEDREAM_5X_COMMON_PARAMETER_DEFINITIONS],
    defaultParameterValues: { ...SEEDREAM_5X_DEFAULT_PARAMETER_VALUES }
  },
  {
    id: SEEDREAM_50_FLASH_MODEL_ID,
    name: 'Doubao Seedream 5.0 Flash',
    description: 'Doubao Seedream 5.0 Flash fast and cost-effective image generation and editing model',
    capabilities: {
      text2image: true,
      image2image: true,
      multiImage: true
    },
    parameterDefinitions: [...SEEDREAM_5X_COMMON_PARAMETER_DEFINITIONS],
    defaultParameterValues: { ...SEEDREAM_5X_DEFAULT_PARAMETER_VALUES }
  }
] as const

export class SeedreamImageAdapter extends AbstractImageProviderAdapter {
  protected normalizeBaseUrl(base: string): string {
    const trimmed = base.replace(/\/$/, '')
    if (/\/api\/v3$/.test(trimmed)) return trimmed
    if (/\/api$/.test(trimmed)) return `${trimmed}/v3`
    return `${trimmed}/api/v3`
  }
  getProvider(): ImageProvider {
    return {
      id: 'seedream',
      name: 'Seedream',
      description: 'Seedream image generation models',
      requiresApiKey: true,
      defaultBaseURL: 'https://ark.cn-beijing.volces.com/api/v3',
      supportsDynamicModels: false,  // 不支持动态获取
      apiKeyUrl: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
      connectionSchema: {
        required: ['apiKey'],
        optional: ['baseURL'],
        fieldTypes: {
          apiKey: 'string',
          baseURL: 'string'
        }
      }
    }
  }

  getModels(): ImageModel[] {
    return SEEDREAM_MODEL_SPECS.map((spec) => ({
      id: spec.id,
      name: spec.name,
      description: spec.description,
      providerId: 'seedream',
      capabilities: { ...spec.capabilities },
      parameterDefinitions: this.getParameterDefinitions(spec.id),
      defaultParameterValues: this.getDefaultParameterValues(spec.id)
    }))
  }

  protected getParameterDefinitions(modelId: string): readonly ImageParameterDefinition[] {
    return this.getModelSpec(modelId).parameterDefinitions.map(definition => ({ ...definition }))
  }

  protected getDefaultParameterValues(modelId: string): Record<string, unknown> {
    return { ...this.getModelSpec(modelId).defaultParameterValues }
  }

  // public async validateConnection(connectionConfig: Record<string, any>): Promise<boolean> {
  //   try {
  //     this.validateConnectionConfig(connectionConfig)
  //     return true
  //   } catch {
  //     return false
  //   }
  // }

  protected getTestImageRequest(testType: 'text2image' | 'image2image'): Omit<ImageRequest, 'configId'> {
    if (testType === 'text2image') {
      return {
        prompt: '一朵花',
        count: 1
      }
    }

    if (testType === 'image2image') {
      return {
        prompt: '把它变成红色',
        count: 1,
        inputImage: {
          b64: AbstractImageProviderAdapter.TEST_IMAGE_BASE64.split(',')[1], // 去掉data:前缀
          mimeType: 'image/png'
        }
      }
    }

    throw new ImageError(IMAGE_ERROR_CODES.UNSUPPORTED_TEST_TYPE, undefined, { testType })
  }

  protected async doGenerate(request: ImageRequest, config: ImageModelConfig): Promise<ImageResult> {
    const overrides: Record<string, any> = { ...config.paramOverrides, ...request.paramOverrides }
    const payload = this.buildPayload(request, config, overrides)

    const inputImages = Array.isArray(request.inputImages)
      ? request.inputImages.filter((image) => typeof image?.b64 === 'string' && image.b64.trim().length > 0)
      : []

    if (inputImages.length > 1) {
      payload.image = inputImages.map((image) => {
        const mime = image.mimeType || 'image/png'
        return `data:${mime};base64,${image.b64}`
      })
    } else if (request.inputImage?.b64) {
      const mime = request.inputImage.mimeType || 'image/png'
      payload.image = `data:${mime};base64,${request.inputImage.b64}`
    } else if (inputImages.length === 1) {
      const mime = inputImages[0].mimeType || 'image/png'
      payload.image = `data:${mime};base64,${inputImages[0].b64}`
    }

    const response = await this.apiCall(config, '/images/generations', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.connectionConfig?.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    })

    const data = response
    const requestedFormat = typeof payload.output_format === 'string' ? payload.output_format : undefined

    // 解析响应
    const images = data.data?.map((item: any) => ({
      url: item.url,
      b64: item.b64_json,
      mimeType: this.getOutputMimeType(item.b64_json, data.output_format || requestedFormat)
    })) || []

    if (images.length === 0) {
      throw new ImageError(IMAGE_ERROR_CODES.INVALID_RESPONSE_FORMAT)
    }

    return {
      images,
      metadata: {
        providerId: 'seedream',
        modelId: config.modelId,
        configId: config.id,
        usage: data.usage
      }
    }
  }

  private getOutputMimeType(b64: string | undefined, format = 'png'): string {
    if (b64) {
      try {
        const header = atob(b64.slice(0, 32))
        if (header.startsWith('\x89PNG\r\n\x1a\n')) return 'image/png'
        if (header.startsWith('\xff\xd8\xff')) return 'image/jpeg'
        if (header.startsWith('RIFF') && header.slice(8, 12) === 'WEBP') return 'image/webp'
      } catch {
        // Fall back to the response/request format if header inspection is unavailable.
      }
    }
    return ({ png: 'image/png', jpeg: 'image/jpeg', jpg: 'image/jpeg', webp: 'image/webp' } as Record<string, string>)[format.toLowerCase()] || 'image/png'
  }

  private async apiCall(config: ImageModelConfig, endpoint: string, options: any) {
    const url = this.resolveEndpointUrl(config, endpoint)
    const response = await fetch(url, options)
    if (!response.ok) {
      let errorMessage: string
      try {
        const errorData = await response.json()
        errorMessage = errorData?.error?.message || errorData?.message || response.statusText
      } catch {
        errorMessage = response.statusText
      }
      throw new ImageError(IMAGE_ERROR_CODES.GENERATION_FAILED, `Seedream API error: ${response.status} ${errorMessage}`)
    }
    return await response.json()
  }

  private getModelSpec(modelId: string): SeedreamModelSpec {
    return SEEDREAM_MODEL_SPECS.find(spec => spec.id === modelId) || {
      id: modelId,
      name: modelId,
      description: `Custom Seedream model ${modelId}`,
      capabilities: {
        text2image: true,
        image2image: true,
        multiImage: true
      },
      parameterDefinitions: [...SEEDREAM_5X_COMMON_PARAMETER_DEFINITIONS],
      defaultParameterValues: { ...SEEDREAM_5X_DEFAULT_PARAMETER_VALUES }
    }
  }

  private buildPayload(request: ImageRequest, config: ImageModelConfig, rawOverrides: Record<string, any>): Record<string, unknown> {
    const overrides = { ...rawOverrides }
    delete overrides.n
    delete overrides.batch_size
    delete overrides.response_format
    delete overrides.outputMimeType

    if (/^doubao-seedream-4[-.]/i.test(config.modelId)) {
      return {
        model: config.modelId,
        prompt: request.prompt,
        sequential_image_generation: 'disabled',
        response_format: 'b64_json',
        ...overrides,
        n: 1
      }
    }

    delete overrides.sequential_image_generation
    if (Array.isArray(overrides.tools) && overrides.tools.length === 0) {
      delete overrides.tools
    }
    if (overrides.background === 'transparent') {
      overrides.output_format = 'png'
    }

    return {
      model: config.modelId,
      prompt: request.prompt,
      response_format: 'b64_json',
      ...overrides
    }
  }
}
