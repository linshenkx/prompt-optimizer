import { describe, it, expect, beforeEach } from 'vitest';
import {
  LLMService,
  ModelManager,
  APIError,
  RequestConfigError,
  Message
} from '../../../src/index';
import { TextModelConfig } from '../../../src/services/model/types';
import { TextAdapterRegistry } from '../../../src/services/llm/adapters/registry';
import { createMockStorage } from '../../mocks/mockStorage';

describe('LLMService', () => {
  let service: LLMService;
  let modelManager: ModelManager;
  let registry: TextAdapterRegistry;

  beforeEach(() => {
    const mockStorage = createMockStorage();
    registry = new TextAdapterRegistry();
    modelManager = new ModelManager(mockStorage, registry);
    service = new LLMService(modelManager, registry);
  });

  const createMockModelConfig = (): TextModelConfig => {
    const adapter = registry.getAdapter('openai');
    return {
      id: 'test-model',
      name: 'Test Model',
      enabled: true,
      providerMeta: adapter.getProvider(),
      modelMeta: adapter.buildDefaultModel('model-1'),
      connectionConfig: {
        apiKey: 'test-key',
        baseURL: 'https://api.test.com'
      },
      paramOverrides: {}
    };
  };

  const mockMessages: Message[] = [
    { role: 'system', content: 'You are a helpful assistant.' },
    { role: 'user', content: 'Hello!' }
  ];

  describe('validateModelConfig', () => {
    it('should throw error when model is disabled', () => {
      const mockConfig = createMockModelConfig();
      const disabledConfig = { ...mockConfig, enabled: false };
      expect(() => service['validateModelConfig'](disabledConfig))
        .toThrow();
    });

    it('should allow empty apiKey for services like Ollama', () => {
      const mockConfig = createMockModelConfig();
      const configWithEmptyApiKey = {
        ...mockConfig,
        connectionConfig: { ...mockConfig.connectionConfig, apiKey: '' }
      };
      // 新架构下不在这里验证 apiKey，Adapter 会处理
      expect(() => service['validateModelConfig'](configWithEmptyApiKey))
        .not.toThrow();
    });

    it('should throw error when provider is missing', () => {
      const mockConfig = createMockModelConfig();
      const invalidConfig = {
        ...mockConfig,
        providerMeta: { ...mockConfig.providerMeta, id: '' }
      };
      expect(() => service['validateModelConfig'](invalidConfig))
        .toThrow();
    });

    it('should throw error when defaultModel is missing', () => {
      const mockConfig = createMockModelConfig();
      const invalidConfig = {
        ...mockConfig,
        modelMeta: { ...mockConfig.modelMeta, id: '' }
      };
      expect(() => service['validateModelConfig'](invalidConfig))
        .toThrow();
    });
  });

  describe('validateMessages', () => {
    it('should validate valid messages', () => {
      expect(() => service['validateMessages'](mockMessages)).not.toThrow();
    });

    it('should throw error for empty messages', () => {
      expect(() => service['validateMessages']([]))
        .toThrow();
    });

    it('should throw error for invalid role', () => {
      const invalidMessages: Message[] = [{ role: 'invalid' as any, content: 'test' }];
      expect(() => service['validateMessages'](invalidMessages))
        .toThrow();
    });

    it('should throw error for missing content', () => {
      const invalidMessages: Message[] = [{ role: 'user', content: '' }];
      expect(() => service['validateMessages'](invalidMessages))
        .toThrow();
    });
  });

  describe('testConnection', () => {
    it('should allow connection test when model is disabled', async () => {
      const mockConfig = createMockModelConfig();
      const disabledConfig = { ...mockConfig, enabled: false };

      await modelManager.addModel(disabledConfig.id, disabledConfig);

      const adapter = registry.getAdapter(disabledConfig.providerMeta.id);
      const sendSpy = vi
        .spyOn(adapter, 'sendMessage')
        .mockResolvedValue({ content: 'ok' });

      await expect(service.testConnection(disabledConfig.id)).resolves.toBeUndefined();
      expect(sendSpy).toHaveBeenCalled();
    });

    it('should still reject sendMessage when model is disabled', async () => {
      const mockConfig = createMockModelConfig();
      const disabledConfig = { ...mockConfig, enabled: false };

      await modelManager.addModel(disabledConfig.id, disabledConfig);

      await expect(
        service.sendMessage([{ role: 'user', content: 'Hello' }], disabledConfig.id)
      ).rejects.toThrow(RequestConfigError);
    });
  });

  describe('fetchModelList', () => {
    it('should reject when dynamic model fetch fails instead of silently falling back to static models', async () => {
      const adapter = registry.getAdapter('openai');

      const spy = vi
        .spyOn(adapter, 'getModelsAsync')
        .mockRejectedValue(new APIError('Unauthorized'));

      await expect(
        service.fetchModelList('openai', {
          connectionConfig: {
            apiKey: 'bad-key',
            baseURL: adapter.getProvider().defaultBaseURL,
          },
        })
      ).rejects.toThrow(APIError);

      expect(spy).toHaveBeenCalled();
    });

    it('should return merged dynamic + static models when dynamic fetch succeeds', async () => {
      const adapter = registry.getAdapter('openai');
      const staticCount = adapter.getModels().length;
      const dynamicModel = adapter.buildDefaultModel('dyn-1');

      vi
        .spyOn(adapter, 'getModelsAsync')
        .mockResolvedValue([dynamicModel]);

      const models = await service.fetchModelList('openai', {
        connectionConfig: {
          apiKey: 'ok-key',
          baseURL: adapter.getProvider().defaultBaseURL,
        },
      });

      expect(models[0]?.value).toBe('dyn-1');
      expect(models).toHaveLength(staticCount + 1);
    });

    it('should let custom text config override the base provider when fetching models', async () => {
      const openaiAdapter = registry.getAdapter('openai');
      const compatibleAdapter = registry.getAdapter('openai-compatible');
      const dynamicModel = compatibleAdapter.buildDefaultModel('remote-custom-model');

      const openaiSpy = vi
        .spyOn(openaiAdapter, 'getModelsAsync')
        .mockResolvedValue([openaiAdapter.buildDefaultModel('should-not-use')]);
      const compatibleSpy = vi
        .spyOn(compatibleAdapter, 'getModelsAsync')
        .mockResolvedValue([dynamicModel]);

      const models = await service.fetchModelList('openai', {
        providerMeta: compatibleAdapter.getProvider(),
        modelMeta: compatibleAdapter.buildDefaultModel('custom-model'),
        connectionConfig: {
          baseURL: 'https://gateway.example.com/v1',
          apiKey: 'test-key',
          customHeaders: {
            'x-auth-token': 'custom-token'
          }
        }
      } as Partial<TextModelConfig>);

      expect(models[0]?.value).toBe('remote-custom-model');
      expect(openaiSpy).not.toHaveBeenCalled();
      expect(compatibleSpy).toHaveBeenCalledTimes(1);

      const fetchedConfig = compatibleSpy.mock.calls[0]?.[0] as TextModelConfig;
      expect(fetchedConfig.providerMeta.id).toBe('openai-compatible');
      expect(fetchedConfig.connectionConfig.customHeaders).toEqual({
        'x-auth-token': 'custom-token'
      });
    });
  });

  describe('testConnection with in-memory draft connectionConfig', () => {
    it('tests a draft connectionConfig without writing to ModelManager and overrides stale baseURL', async () => {
      const adapter = registry.getAdapter('deepseek');
      const sendSpy = vi
        .spyOn(adapter, 'sendMessage')
        .mockResolvedValue({ content: 'ok' });

      const officialUrl = adapter.getProvider().defaultBaseURL;
      const customGetModel = vi.fn().mockResolvedValue({
        id: 'deepseek',
        name: 'DeepSeek',
        enabled: false,
        providerMeta: adapter.getProvider(),
        modelMeta: adapter.getModels()[0],
        connectionConfig: {
          baseURL: 'https://stale-proxy.example/v1',
          apiKey: '',
        },
        paramOverrides: {},
      } satisfies TextModelConfig);

      const isolatedService = new LLMService({ getModel: customGetModel }, registry);
      await isolatedService.testConnection('deepseek', {
        modelId: adapter.getModels()[0].id,
        connectionConfig: {
          baseURL: officialUrl,
          apiKey: 'sk-draft-only',
        },
      });

      expect(sendSpy).toHaveBeenCalledTimes(1);
      const sentConfig = sendSpy.mock.calls[0]?.[1] as TextModelConfig;
      expect(sentConfig.connectionConfig).toEqual({
        baseURL: officialUrl,
        apiKey: 'sk-draft-only',
      });
    });

    it('tests an unstored provider draft in memory when getModel returns undefined', async () => {
      const adapter = registry.getAdapter('deepseek');
      const sendSpy = vi
        .spyOn(adapter, 'sendMessage')
        .mockResolvedValue({ content: 'ok' });

      const officialUrl = adapter.getProvider().defaultBaseURL;
      const emptyService = new LLMService({ getModel: vi.fn().mockResolvedValue(undefined) }, registry);

      await emptyService.testConnection('deepseek', {
        connectionConfig: {
          baseURL: officialUrl,
          apiKey: 'sk-new-only',
        },
      });

      expect(sendSpy).toHaveBeenCalledTimes(1);
      const sentConfig = sendSpy.mock.calls[0]?.[1] as TextModelConfig;
      expect(sentConfig.providerMeta.id).toBe('deepseek');
      expect(sentConfig.connectionConfig.apiKey).toBe('sk-new-only');
    });

    it('preserves explicit empty draft {} clearing paramOverrides while connectionConfig-only draft keeps stored params', async () => {
      const adapter = registry.getAdapter('deepseek');
      const sendSpy = vi
        .spyOn(adapter, 'sendMessage')
        .mockResolvedValue({ content: 'ok' });

      const stored: TextModelConfig = {
        id: 'deepseek',
        name: 'DeepSeek',
        enabled: true,
        providerMeta: adapter.getProvider(),
        modelMeta: adapter.getModels()[0],
        connectionConfig: {
          baseURL: adapter.getProvider().defaultBaseURL,
          apiKey: 'sk-stored',
        },
        paramOverrides: { temperature: 0.7 },
      };

      const isolatedService = new LLMService({ getModel: vi.fn().mockResolvedValue(stored) }, registry);

      await isolatedService.testConnection('deepseek', {});
      expect((sendSpy.mock.calls[0]?.[1] as TextModelConfig).paramOverrides).toEqual({});

      await isolatedService.testConnection('deepseek', {
        connectionConfig: {
          baseURL: adapter.getProvider().defaultBaseURL,
          apiKey: 'sk-draft',
        },
      });
      expect((sendSpy.mock.calls[1]?.[1] as TextModelConfig).paramOverrides).toEqual({ temperature: 0.7 });
    });

    it('switches adapter in memory when draft.providerId differs from the stored model provider', async () => {
      const openaiAdapter = registry.getAdapter('openai');
      const compatibleAdapter = registry.getAdapter('openai-compatible');
      const openaiSpy = vi
        .spyOn(openaiAdapter, 'sendMessage')
        .mockResolvedValue({ content: 'should-not-call' });
      const compatibleSpy = vi
        .spyOn(compatibleAdapter, 'sendMessage')
        .mockResolvedValue({ content: 'ok' });

      const storedOpenAI: TextModelConfig = {
        id: 'openai',
        name: 'OpenAI',
        enabled: true,
        providerMeta: openaiAdapter.getProvider(),
        modelMeta: openaiAdapter.buildDefaultModel('gpt-5-mini'),
        connectionConfig: {
          baseURL: 'https://api.openai.com/v1',
          apiKey: 'sk-old',
        },
        paramOverrides: {},
      };

      const isolatedService = new LLMService({ getModel: vi.fn().mockResolvedValue(storedOpenAI) }, registry);
      await isolatedService.testConnection('openai', {
        providerId: 'openai-compatible',
        modelId: 'custom-gateway-model',
        paramOverrides: { temperature: 0.2 },
        connectionConfig: {
          baseURL: 'https://gateway.example.com/v1',
          apiKey: 'sk-gateway',
          customHeaders: { 'x-auth-token': 'gateway-token' },
        },
      });

      expect(openaiSpy).not.toHaveBeenCalled();
      expect(compatibleSpy).toHaveBeenCalledTimes(1);
      const sentConfig = compatibleSpy.mock.calls[0]?.[1] as TextModelConfig;
      expect(sentConfig.providerMeta.id).toBe('openai-compatible');
      expect(sentConfig.modelMeta.id).toBe('custom-gateway-model');
      expect(sentConfig.connectionConfig).toEqual({
        baseURL: 'https://gateway.example.com/v1',
        apiKey: 'sk-gateway',
        customHeaders: { 'x-auth-token': 'gateway-token' },
      });
      expect(sentConfig.paramOverrides).toEqual({ temperature: 0.2 });
    });

    it('skips colliding stored config when skipStoredLookup is true (create-mode draft)', async () => {
      const openaiAdapter = registry.getAdapter('openai');
      const sendSpy = vi
        .spyOn(openaiAdapter, 'sendMessage')
        .mockResolvedValue({ content: 'ok' });

      const getModel = vi.fn().mockResolvedValue({
        id: 'openai',
        name: 'OpenAI',
        enabled: true,
        providerId: 'openai',
        modelId: 'gpt-5-mini',
        providerMeta: openaiAdapter.getProvider(),
        modelMeta: openaiAdapter.buildDefaultModel('gpt-5-mini'),
        availableModels: [openaiAdapter.buildDefaultModel('gpt-5-mini')],
        connectionConfig: {
          baseURL: 'https://api.openai.com/v1',
          apiKey: 'sk-stored',
        },
        paramOverrides: {},
      } satisfies TextModelConfig);

      const isolatedService = new LLMService({ getModel }, registry);
      await isolatedService.testConnection('openai', {
        providerId: 'openai',
        modelId: 'custom-unlisted-model',
        paramOverrides: {},
        connectionConfig: {
          baseURL: 'https://api.openai.com/v1',
          apiKey: 'sk-new-conn',
        },
        skipStoredLookup: true,
      });

      expect(getModel).not.toHaveBeenCalled();
      expect(sendSpy).toHaveBeenCalledTimes(1);
      const sentConfig = sendSpy.mock.calls[0]?.[1] as TextModelConfig;
      expect(sentConfig.modelMeta.id).toBe('custom-unlisted-model');
      expect(sentConfig.connectionConfig.apiKey).toBe('sk-new-conn');
    });

    it('preserves custom paramOverrides like headers on full API drafts and enforces save-time parameter validation', async () => {
      const compatibleAdapter = registry.getAdapter('openai-compatible');
      const sendSpy = vi
        .spyOn(compatibleAdapter, 'sendMessage')
        .mockResolvedValue({ content: 'ok' });

      const isolatedService = new LLMService({ getModel: vi.fn().mockResolvedValue(undefined) }, registry);

      // Valid custom body param `headers` must not be stripped by local-parameter sanitization.
      await isolatedService.testConnection('openai-compatible', {
        providerId: 'openai-compatible',
        modelId: 'custom-model',
        paramOverrides: { headers: { route: 'batch' } },
        connectionConfig: {
          baseURL: 'https://gateway.example.com/v1',
          apiKey: 'sk-gateway',
        },
        skipStoredLookup: true,
      });

      expect(sendSpy).toHaveBeenCalledTimes(1);
      expect((sendSpy.mock.calls[0]?.[1] as TextModelConfig).paramOverrides).toEqual({
        headers: { route: 'batch' },
      });

      // Invalid parameter value (e.g. `temperature: []`) must fail validation before calling adapter.
      sendSpy.mockClear();
      await expect(
        isolatedService.testConnection('openai-compatible', {
          providerId: 'openai-compatible',
          modelId: 'custom-model',
          paramOverrides: { temperature: [] },
          connectionConfig: {
            baseURL: 'https://gateway.example.com/v1',
            apiKey: 'sk-gateway',
          },
          skipStoredLookup: true,
        })
      ).rejects.toThrow(/temperature/i);
      expect(sendSpy).not.toHaveBeenCalled();
    });

    it('rejects a providerId switch when connectionConfig is omitted without calling any adapter', async () => {
      const openaiAdapter = registry.getAdapter('openai');
      const ollamaAdapter = registry.getAdapter('ollama');
      const openaiSpy = vi
        .spyOn(openaiAdapter, 'sendMessage')
        .mockResolvedValue({ content: 'ok' });
      const ollamaSpy = vi
        .spyOn(ollamaAdapter, 'sendMessage')
        .mockResolvedValue({ content: 'ok' });

      const storedOpenAI: TextModelConfig = {
        id: 'openai',
        name: 'OpenAI',
        enabled: true,
        providerMeta: openaiAdapter.getProvider(),
        modelMeta: openaiAdapter.buildDefaultModel('gpt-5-mini'),
        connectionConfig: {
          baseURL: 'https://api.openai.com/v1',
          apiKey: 'sk-old',
        },
        paramOverrides: {},
      };

      const isolatedService = new LLMService({ getModel: vi.fn().mockResolvedValue(storedOpenAI) }, registry);

      await expect(
        isolatedService.testConnection('openai', {
          providerId: 'ollama',
          modelId: 'llama3.2',
        })
      ).rejects.toThrow(/connectionConfig/i);

      expect(openaiSpy).not.toHaveBeenCalled();
      expect(ollamaSpy).not.toHaveBeenCalled();
    });
  });
});
