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

export class OpenRouterImageAdapter extends AbstractImageProviderAdapter {
  protected normalizeBaseUrl(base: string): string {
    const trimmed = base.replace(/\/$/, '')
    if (/\/api\/v1$/.test(trimmed)) return trimmed
    if (/\/api$/.test(trimmed)) return `${trimmed}/v1`
    return `${trimmed}/api/v1`
  }
  getProvider(): ImageProvider {
    return {
      id: 'openrouter',
      name: 'OpenRouter',
      description: 'OpenRouter image generation service with dynamically discovered image-capable models',
      requiresApiKey: true,
      defaultBaseURL: 'https://openrouter.ai/api/v1',
      supportsDynamicModels: true,
      apiKeyUrl: 'https://openrouter.ai/settings/keys',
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

  // 静态预设模型（作为后备）
  getModels(): ImageModel[] {
    return [
      {
        id: 'google/gemini-3.1-flash-image',
        name: 'Gemini 3.1 Flash Image (Nano Banana 2)',
        description: 'Google Gemini 3.1 Flash image model via OpenRouter with text-to-image, image editing, and multi-turn editing support',
        providerId: 'openrouter',
        capabilities: {
          text2image: true,
          image2image: true,
          multiImage: true
        },
        parameterDefinitions: [],
        defaultParameterValues: {}
      },
      {
        id: 'openai/gpt-5-image-mini',
        name: 'GPT-5 Image Mini',
        description: 'OpenAI GPT-5 Image Mini via OpenRouter with text-to-image and image editing support',
        providerId: 'openrouter',
        capabilities: {
          text2image: true,
          image2image: true,
          multiImage: true
        },
        parameterDefinitions: [],
        defaultParameterValues: {}
      }
    ]
  }

  /**
   * 动态获取支持图像输出的模型列表
   * 通过 OpenRouter /models API 获取所有模型，过滤 output_modalities 包含 "image" 的模型
   */
  public async getModelsAsync(connectionConfig: Record<string, any>): Promise<ImageModel[]> {
    const apiKey = connectionConfig?.apiKey
    const baseUrl = this.normalizeBaseUrl(
      (typeof connectionConfig?.baseURL === 'string' && connectionConfig.baseURL.trim())
        ? connectionConfig.baseURL.trim()
        : this.getProvider().defaultBaseURL,
    )

    try {
      const response = await fetch(`${baseUrl}/models`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          ...(apiKey ? { 'Authorization': `Bearer ${apiKey}` } : {})
        }
      })

      if (!response.ok) {
        console.warn(`OpenRouter models API error: ${response.status}`)
        return this.getModels()
      }

      const data = await response.json()
      const models = data.data || []

      // 过滤支持图像输出的模型
      const imageModels: ImageModel[] = models
        .filter((model: any) => {
          const outputModalities = model.architecture?.output_modalities || []
          return outputModalities.includes('image')
        })
        .map((model: any) => {
          const inputModalities = model.architecture?.input_modalities || []
          const supportsImageInput = inputModalities.includes('image')

          return {
            id: model.id,
            name: model.name || model.id,
            description: model.description || `${model.name || model.id} image generation model`,
            providerId: 'openrouter',
            capabilities: {
              text2image: true,
              image2image: supportsImageInput,
              multiImage: supportsImageInput
            },
            parameterDefinitions: [],
            defaultParameterValues: {}
          }
        })

      return imageModels.length > 0 ? imageModels : this.getModels()
    } catch (error) {
      console.warn('Failed to fetch OpenRouter models:', error)
      return this.getModels()
    }
  }

  protected getTestImageRequest(testType: 'text2image' | 'image2image'): Omit<ImageRequest, 'configId'> {
    if (testType === 'text2image') {
      return {
        prompt: 'a simple red flower',
        count: 1
      }
    }

    if (testType === 'image2image') {
      return {
        prompt: 'make this image more colorful',
        inputImage: {
          b64: AbstractImageProviderAdapter.TEST_IMAGE_BASE64.split(',')[1], // 去除data URL前缀
          mimeType: 'image/png'
        },
        count: 1
      }
    }

    throw new ImageError(IMAGE_ERROR_CODES.UNSUPPORTED_TEST_TYPE, undefined, { testType })
  }

  protected getParameterDefinitions(_modelId: string): readonly ImageParameterDefinition[] {
    // OpenRouter 不暴露用户级参数，modalities在API调用时自动设置
    return []
  }

  protected getDefaultParameterValues(_modelId: string): Record<string, unknown> {
    // OpenRouter 不需要用户级参数配置
    return {}
  }

  protected async doGenerate(request: ImageRequest, config: ImageModelConfig): Promise<ImageResult> {
    // 构建 OpenRouter Chat API 请求
    const messages: any[] = [
      {
        role: 'user',
        content: request.prompt
      }
    ]

    const inputImages =
      Array.isArray(request.inputImages) && request.inputImages.length > 0
        ? request.inputImages
        : request.inputImage
          ? [request.inputImage]
          : []

    // 如果有输入图像，添加到消息中
    if (inputImages.length > 0) {
      messages[0].content = [
        { type: 'text', text: request.prompt },
        ...inputImages.map((inputImage) => ({
          type: 'image_url',
          image_url: {
            url: `data:${inputImage.mimeType || 'image/png'};base64,${inputImage.b64}`
          }
        }))
      ]
    }

    const payload = {
      model: config.modelId,
      messages,
      // modalities 是OpenRouter内部参数，固定设置
      modalities: ['image', 'text']
      // 不合并用户参数覆盖，因为OpenRouter图像生成不需要额外配置
    }

    const response = await this.apiCall(config, '/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${config.connectionConfig?.apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    })

    // 解析响应
    const choice = response.choices?.[0]
    if (!choice) {
      throw new ImageError(IMAGE_ERROR_CODES.INVALID_RESPONSE_FORMAT)
    }

    const message = choice.message
    const images = message.images || []

    // 转换图像格式
    const resultImages = images.map((img: any) => {
      const dataUrl = img.image_url?.url
      if (!dataUrl || !dataUrl.startsWith('data:')) {
        throw new ImageError(IMAGE_ERROR_CODES.INVALID_RESPONSE_FORMAT)
      }

      // 解析 data URL: data:image/png;base64,iVBORw0KGgo...
      const [header, base64Data] = dataUrl.split(',')
      const mimeMatch = header.match(/data:([^;]+)/)
      const mimeType = mimeMatch?.[1] || 'image/png'

      return {
        b64: base64Data,
        mimeType,
        url: dataUrl // 保留原始 data URL
      }
    })

    return {
      images: resultImages,
      text: message.content || undefined,
      metadata: {
        providerId: 'openrouter',
        modelId: config.modelId,
        configId: config.id,
        finishReason: choice.finish_reason,
        usage: response.usage
      }
    }
  }

  private async apiCall(config: ImageModelConfig, endpoint: string, options: any) {
    const url = this.resolveEndpointUrl(config, endpoint)
    const response = await fetch(url, options)

    if (!response.ok) {
      // 直接穿透错误，不做特殊处理
      const errorText = await response.text()
      throw new ImageError(
        IMAGE_ERROR_CODES.GENERATION_FAILED,
        `OpenRouter API error: ${response.status} ${response.statusText}${errorText ? ': ' + errorText : ''}`
      )
    }

    return await response.json()
  }
}
