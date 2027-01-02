import type { TextModel, TextProvider } from '../types'
import { OpenAIAdapter } from './openai-adapter'

interface ModelPreset {
  id: string
  name: string
  description: string
  capabilities?: Partial<TextModel['capabilities']>
}

const VOLCENGINE_ARK_STATIC_MODELS: readonly ModelPreset[] = [
  {
    id: 'doubao-seed-2-1-pro-260915',
    name: 'Doubao Seed 2.1 Pro',
    description: 'Volcengine Ark Doubao Seed 2.1 Pro flagship reasoning and multimodal model',
    capabilities: {
      supportsTools: true,
      supportsReasoning: true,
      maxContextLength: 256000,
    },
  },
  {
    id: 'doubao-seed-2-2-turbo-261215',
    name: 'Doubao Seed 2.2 Turbo',
    description: 'Volcengine Ark Doubao Seed 2.2 Turbo fast and cost-efficient model',
    capabilities: {
      supportsTools: true,
      supportsReasoning: true,
      maxContextLength: 256000,
    },
  },
  {
    id: 'doubao-seed-2-1-lite-260915',
    name: 'Doubao Seed 2.1 Lite',
    description: 'Volcengine Ark Doubao Seed 2.1 Lite lightweight text model',
    capabilities: {
      supportsTools: true,
      supportsReasoning: false,
      maxContextLength: 256000,
    },
  },
  {
    id: 'doubao-seed-2-0-pro-260215',
    name: 'Doubao Seed 2.0 Pro',
    description: 'Volcengine Ark Doubao Seed 2.0 Pro general-purpose reasoning model',
    capabilities: {
      supportsTools: true,
      supportsReasoning: true,
      maxContextLength: 256000,
    },
  },
  {
    id: 'doubao-seed-2-0-lite-260428',
    name: 'Doubao Seed 2.0 Lite',
    description: 'Volcengine Ark Doubao Seed 2.0 Lite lightweight text model',
    capabilities: {
      supportsTools: true,
      supportsReasoning: false,
      maxContextLength: 256000,
    },
  },
]

export class VolcengineArkAdapter extends OpenAIAdapter {
  public getProvider(): TextProvider {
    return {
      id: 'volcengine-ark',
      name: 'Volcengine Ark',
      description: 'Volcengine Ark OpenAI-compatible text models (Doubao Seed & custom ep-* endpoints)',
      requiresApiKey: true,
      defaultBaseURL: 'https://ark.cn-beijing.volces.com/api/v3',
      supportsDynamicModels: true,
      apiKeyUrl: 'https://console.volcengine.com/ark/region:ark+cn-beijing/apiKey',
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

  public getModels(): TextModel[] {
    return VOLCENGINE_ARK_STATIC_MODELS.map((preset) => {
      const baseModel = this.buildDefaultModel(preset.id)
      return {
        ...baseModel,
        name: preset.name,
        description: preset.description,
        capabilities: {
          ...baseModel.capabilities,
          ...(preset.capabilities ?? {}),
        },
      }
    })
  }
}
