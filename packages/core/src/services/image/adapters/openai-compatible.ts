import type { ImageModel, ImageProvider } from '../types'
import { OpenAIImageAdapter } from './openai'

/**
 * OpenAI-compatible gateway image adapter (/v1/images/generations & /v1/images/edits).
 * Allows optional API keys for local gateways (e.g. Magpie, LiteLLM) and delegates
 * the model catalog to the user's gateway rather than offering OpenAI static models.
 */
export class OpenAICompatibleImageAdapter extends OpenAIImageAdapter {
  getProvider(): ImageProvider {
    return {
      id: 'openai-compatible',
      name: 'OpenAI Compatible',
      description: 'OpenAI-compatible image generation gateway (/v1/images/generations)',
      requiresApiKey: false,
      defaultBaseURL: 'http://localhost:11434/v1',
      supportsDynamicModels: true,
      connectionSchema: {
        required: [],
        optional: ['baseURL', 'apiKey'],
        fieldTypes: {
          baseURL: 'string',
          apiKey: 'string',
        },
      },
    }
  }

  getModels(): ImageModel[] {
    return []
  }
}
