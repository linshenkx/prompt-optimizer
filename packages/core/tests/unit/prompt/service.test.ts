import { vi, describe, beforeEach, it, expect, afterEach } from 'vitest'
import {
  createLLMService,
  createModelManager,
  createTemplateManager,
  createHistoryManager,
  createPreferenceService,
  PromptService,
  OptimizationRequest,
  OptimizationError,
  TestError,
  IStorageProvider,
  MemoryStorageProvider,
} from '../../../src'
import { TextModelConfig } from '../../../src/services/model/types'
import { TextAdapterRegistry } from '../../../src/services/llm/adapters/registry'
import { createTemplateLanguageService } from '../../../src/services/template/languageService'

describe('PromptService', () => {
  let storageProvider: IStorageProvider;
  let promptService: PromptService;
  let modelManager: any;
  let llmService: any;
  let templateManager: any;
  let historyManager: any;
  let languageService: any;
  let registry: TextAdapterRegistry;

  beforeEach(async () => {
    storageProvider = new MemoryStorageProvider();

    // 清理存储状态
    await storageProvider.clearAll();

    // Create all required services
    registry = new TextAdapterRegistry();
    languageService = createTemplateLanguageService(createPreferenceService(storageProvider));
    templateManager = createTemplateManager(storageProvider, languageService);
    historyManager = createHistoryManager(storageProvider);
    modelManager = createModelManager(storageProvider);
    llmService = createLLMService(modelManager);

    // Create TextModelConfig
    const adapter = registry.getAdapter('openai');
    const mockModelConfig: TextModelConfig = {
      id: 'test-model',
      name: 'test-model',
      enabled: true,
      providerMeta: adapter.getProvider(),
      modelMeta: adapter.buildDefaultModel('test-model'),
      connectionConfig: {
        apiKey: 'test-key',
        baseURL: 'https://test.api'
      },
      paramOverrides: {}
    };

    // Initialize services
    await modelManager.addModel('test-model', mockModelConfig);

    // Create PromptService directly
    promptService = new PromptService(modelManager, llmService, templateManager, historyManager);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('optimizePrompt', () => {
    it('应该成功优化提示词', async () => {
      vi.spyOn(llmService, 'sendMessage').mockResolvedValue('优化后的提示词');

      const request: OptimizationRequest = {
        optimizationMode: 'system',
        targetPrompt: 'test prompt',
        modelKey: 'test-model',
      };
      const result = await promptService.optimizePrompt(request);
      expect(result).toBe('优化后的提示词');
      expect(llmService.sendMessage).toHaveBeenCalled();
    });

    it('当模型不存在时应抛出错误', async () => {
      const request: OptimizationRequest = {
        optimizationMode: 'system',
        targetPrompt: 'test prompt',
        modelKey: 'non-existent-model',
      };
      await expect(promptService.optimizePrompt(request)).rejects.toThrow(OptimizationError);
    });
  });

  describe('message optimization templates', () => {
    const request = {
      modelKey: 'test-model',
      selectedMessageId: 'selected',
      messages: [{ id: 'selected', role: 'user' as const, content: 'Summarize the meeting' }],
    };
    const handlers = { onToken: vi.fn(), onComplete: vi.fn(), onError: vi.fn() };

    it.each([
      ['en-US', 'context-message-optimize-en'],
      ['zh-CN', 'context-message-optimize'],
    ])('uses the %s default for both message APIs', async (language, expectedId) => {
      await languageService.setLanguage(language);
      const getTemplate = vi.spyOn(templateManager, 'getTemplate');
      const send = vi.spyOn(llmService, 'sendMessage').mockResolvedValue('Summarize in three bullets');
      const stream = vi.spyOn(llmService, 'sendMessageStream').mockResolvedValue(undefined);

      await promptService.optimizeMessage(request);
      expect(getTemplate).toHaveBeenLastCalledWith(expectedId);
      await promptService.optimizeMessageStream(request, handlers);
      expect(getTemplate).toHaveBeenLastCalledWith(expectedId);
      expect(stream.mock.calls[0][0]).toEqual(send.mock.calls[0][0]);
    });

    it('honors explicit message templates and rejects unknown IDs', async () => {
      await languageService.setLanguage('en-US');
      const getTemplate = vi.spyOn(templateManager, 'getTemplate');
      const send = vi.spyOn(llmService, 'sendMessage').mockResolvedValue('Summarize in three bullets');
      const stream = vi.spyOn(llmService, 'sendMessageStream').mockResolvedValue(undefined);
      const explicit = { ...request, templateId: 'context-analytical-optimize-en' };
      await promptService.optimizeMessage(explicit);
      await promptService.optimizeMessageStream(explicit, handlers);
      expect(getTemplate.mock.calls).toEqual([[explicit.templateId], [explicit.templateId]]);

      const missing = { ...request, templateId: 'missing' };
      await expect(promptService.optimizeMessage(missing)).rejects.toThrow(OptimizationError);
      await expect(promptService.optimizeMessageStream(missing, handlers)).rejects.toThrow(OptimizationError);
      expect(send).toHaveBeenCalledTimes(1);
      expect(stream).toHaveBeenCalledTimes(1);
    });
  });

  describe('testPrompt', () => {
    it('应该成功测试提示词', async () => {
      vi.spyOn(llmService, 'sendMessage').mockResolvedValue('测试结果');

      const result = await promptService.testPrompt(
        'system prompt',
        'user prompt',
        'test-model',
      );
      expect(result).toBe('测试结果');
    });

    it('当模型不存在时应抛出错误', async () => {
      await expect(
        promptService.testPrompt(
          'system prompt',
          'user prompt',
          'non-existent-model',
        ),
      ).rejects.toThrow(TestError);
    });
  });

  describe('getHistory', () => {
    it('应该返回历史记录', async () => {
      const history = await promptService.getHistory();
      expect(Array.isArray(history)).toBe(true);
    });
  });
});
