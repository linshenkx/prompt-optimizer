import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GeminiAdapter } from '../../../src/services/llm/adapters/gemini-adapter';
import type { TextModelConfig, Message } from '../../../src/services/llm/types';

// 单元测试不应触发真实网络请求，必要处通过最小 mock 隔离 SDK

describe('GeminiAdapter', () => {
  let adapter: GeminiAdapter;

  const mockConfig: TextModelConfig = {
    id: 'gemini',
    name: 'Gemini',
    enabled: true,
    providerMeta: {
      id: 'gemini',
      name: 'Google Gemini',
      description: 'Google Generative AI models',
      requiresApiKey: true,
      defaultBaseURL: 'https://generativelanguage.googleapis.com',
      supportsDynamicModels: true, // 更新为 true
      connectionSchema: {
        required: ['apiKey'],
        optional: ['baseURL'],
        fieldTypes: {
          apiKey: 'string',
          baseURL: 'string'
        }
      }
    },
    modelMeta: {
      id: 'gemini-2.5-flash',
      name: 'Gemini 2.5 Flash',
      description: 'Latest Gemini model',
      providerId: 'gemini',
      capabilities: {
        supportsTools: true,
        supportsReasoning: false,
        maxContextLength: 1000000
      },
      parameterDefinitions: [],
      defaultParameterValues: {}
    },
    connectionConfig: {
      apiKey: 'test-api-key',
      baseURL: 'https://generativelanguage.googleapis.com'
    },
    paramOverrides: {}
  };

  const mockMessages: Message[] = [
    { role: 'user', content: 'Hello, Gemini!' }
  ];

  const imageRequest = {
    systemPrompt: 'system prompt',
    userPrompt: 'describe this image',
    images: [{ b64: 'ZmFrZQ==', mimeType: 'image/png' }]
  };
  const usageMetadata = {
    promptTokenCount: 12,
    candidatesTokenCount: 4,
    thoughtsTokenCount: 3,
    cachedContentTokenCount: 5,
    totalTokenCount: 19
  };
  const expectedUsage = { inputTokens: 12, outputTokens: 7, cachedInputTokens: 5, totalTokens: 19 };

  beforeEach(() => {
    adapter = new GeminiAdapter();
  });

  describe('getProvider', () => {
    it('should return Gemini provider metadata', () => {
      const provider = adapter.getProvider();

      expect(provider.id).toBe('gemini');
      expect(provider.name).toBe('Google Gemini');
      expect(provider.defaultBaseURL).toBe('https://generativelanguage.googleapis.com');
      expect(provider.supportsDynamicModels).toBe(true); // 更新期望值
      expect(provider.requiresApiKey).toBe(true);
    });
  });

  describe('getModels', () => {
    it('should return static Gemini models list', () => {
      const models = adapter.getModels();

      expect(Array.isArray(models)).toBe(true);
      expect(models.length).toBeGreaterThan(0);

      expect(models.map(model => model.id)).toEqual([
        'gemini-4-hydrogen',
        'gemini-4-neon',
        'gemini-4-carbon'
      ]);
      expect(models[0].providerId).toBe('gemini');
    });
  });

  describe('buildDefaultModel', () => {
    it('should build valid TextModel for unknown model ID', () => {
      const model = adapter.buildDefaultModel('unknown-gemini-model');

      expect(model.id).toBe('unknown-gemini-model');
      expect(model.providerId).toBe('gemini');
      expect(model.capabilities).toBeDefined();
    });
  });

  describe('parameter definitions', () => {
    it('should include thinking parameters in definitions', () => {
      const models = adapter.getModels();
      const model = models[0];

      const paramNames = model.parameterDefinitions.map(p => p.name);

      // Gemini 4 支持常规采样参数与 thinkingLevel
      expect(paramNames).toContain('temperature');
      expect(paramNames).toContain('topP');
      expect(paramNames).toContain('maxOutputTokens');

      // Gemini 4 使用 thinkingLevel，不再使用 token budget
      expect(paramNames).not.toContain('thinkingBudget');
      expect(paramNames).toContain('thinkingLevel');
      expect(paramNames).toContain('includeThoughts');

      const thinkingLevel = model.parameterDefinitions.find(p => p.name === 'thinkingLevel');
      expect(thinkingLevel?.allowedValues).toEqual(['low', 'medium', 'high', 'xhigh']);

      const includeThoughts = model.parameterDefinitions.find(p => p.name === 'includeThoughts');
      expect(includeThoughts).toBeDefined();
      expect(includeThoughts?.type).toBe('boolean');
      expect(includeThoughts?.description).toContain('Gemini 2.5+');
    });

    it('should NOT enable thinking parameters by default', () => {
      const models = adapter.getModels();
      const model = models[0];

      const defaultValues = model.defaultParameterValues || {};

      // 默认值现在返回空对象，让服务器使用官方默认值
      // 这是为了避免客户端错误默认值影响效果
      expect(defaultValues).toEqual({});

      // 验证参数定义中包含思考参数
      const paramNames = model.parameterDefinitions.map(p => p.name);
      expect(paramNames).toContain('thinkingLevel');
      expect(paramNames).toContain('includeThoughts');
    });
  });

  describe('error handling', () => {
    it('filters deprecated sampling parameters for Gemini 3.6 requests', async () => {
      const generateContent = vi.fn().mockResolvedValue({
        text: 'ok',
        candidates: [{ content: { parts: [{ text: 'ok' }] } }]
      });
      (adapter as any).createClient = () => ({ models: { generateContent } });

      await adapter.sendMessage(mockMessages, {
        ...mockConfig,
        modelMeta: adapter.buildDefaultModel('gemini-3.6-flash'),
        paramOverrides: {
          temperature: 0.2,
          topP: 0.8,
          topK: 20,
          candidateCount: 2,
          thinkingBudget: 2000,
          thinkingLevel: 'high',
          maxOutputTokens: 2048
        }
      });

      const requestConfig = generateContent.mock.calls[0][0].config;
      expect(requestConfig.temperature).toBeUndefined();
      expect(requestConfig.topP).toBeUndefined();
      expect(requestConfig.topK).toBeUndefined();
      expect(requestConfig.candidateCount).toBeUndefined();
      expect(requestConfig.maxOutputTokens).toBe(2048);
      expect(requestConfig.thinkingConfig).toEqual({ thinkingLevel: 'high' });
    });

    it('sends thinkingLevel and temperature for Gemini 4 requests', async () => {
      const generateContent = vi.fn().mockResolvedValue({
        text: 'ok',
        candidates: [{ content: { parts: [{ text: 'ok' }] } }]
      });
      (adapter as any).createClient = () => ({ models: { generateContent } });

      await adapter.sendMessage(mockMessages, {
        ...mockConfig,
        modelMeta: adapter.getModels()[0],
        paramOverrides: {
          temperature: 0.7,
          thinkingBudget: 2000,
          thinkingLevel: 'xhigh',
          maxOutputTokens: 2048
        }
      });

      const requestConfig = generateContent.mock.calls[0][0].config;
      expect(requestConfig.temperature).toBe(0.7);
      expect(requestConfig.maxOutputTokens).toBe(2048);
      expect(requestConfig.thinkingConfig).toEqual({ thinkingLevel: 'xhigh' });
    });

    it('should throw error when API key is missing', async () => {
      const configWithoutKey = {
        ...mockConfig,
        connectionConfig: {
          ...mockConfig.connectionConfig,
          apiKey: ''
        }
      };

      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      // 避免调用真实 SDK / 网络：注入一个会拒绝的 client
      (adapter as any).createClient = () => ({
        models: {
          generateContent: vi.fn().mockRejectedValue(new Error('Missing API key'))
        }
      });

      await expect(adapter.sendMessage(mockMessages, configWithoutKey)).rejects.toThrow(
        'Missing API key'
      );

      errorSpy.mockRestore();
    });
  });

  describe('token usage', () => {
    it('reads usage metadata from non-streaming text and image responses', async () => {
      const generateContent = vi.fn().mockResolvedValue({ text: 'Answer', usageMetadata });
      (adapter as any).createClient = () => ({ models: { generateContent } });

      const textResponse = await adapter.sendMessage(mockMessages, mockConfig);
      const imageResponse = await adapter.sendImageUnderstanding(imageRequest, mockConfig);

      expect(textResponse.metadata?.usage).toEqual(expectedUsage);
      expect(imageResponse.metadata?.usage).toEqual(expectedUsage);
    });

    it('preserves thought reasoning on non-streaming responses when response.text is present', async () => {
      const generateContent = vi.fn().mockResolvedValue({
        text: 'Final answer',
        candidates: [
          {
            finishReason: 'STOP',
            content: {
              parts: [
                { text: 'Step 1: analyze. ', thought: true },
                { text: 'Step 2: conclude.', thought: true },
                { text: 'Final answer' }
              ]
            }
          }
        ],
        usageMetadata
      });
      (adapter as any).createClient = () => ({ models: { generateContent } });

      const response = await adapter.sendMessage(mockMessages, mockConfig);

      expect(response.content).toBe('Final answer');
      expect(response.reasoning).toBe('Step 1: analyze. Step 2: conclude.');
      expect(response.metadata?.usage).toEqual(expectedUsage);
    });

    it.each(['text', 'tools'] as const)('keeps the latest valid usage for the %s stream', async mode => {
      const generateContentStream = vi.fn().mockResolvedValue({
        async *[Symbol.asyncIterator]() {
          yield { text: 'Answer', usageMetadata: { promptTokenCount: 1 } };
          yield { usageMetadata };
          yield { usageMetadata: { promptTokenCount: -1 } };
        }
      });
      (adapter as any).createClient = () => ({ models: { generateContentStream } });
      const callbacks = { onToken: vi.fn(), onComplete: vi.fn(), onError: vi.fn() };

      if (mode === 'tools') {
        await adapter['doSendMessageStreamWithTools'](mockMessages, mockConfig, [
          { type: 'function', function: { name: 'lookup', parameters: { type: 'object' } } }
        ], callbacks);
      } else {
        await adapter.sendMessageStream(mockMessages, mockConfig, callbacks);
      }

      expect(callbacks.onToken).toHaveBeenCalledWith('Answer');
      expect(callbacks.onComplete).toHaveBeenCalledWith(expect.objectContaining({
        content: 'Answer',
        metadata: { model: mockConfig.modelMeta.id, usage: expectedUsage }
      }));
      expect(callbacks.onError).not.toHaveBeenCalled();
    });
  });

  describe('sendImageUnderstandingStream', () => {
    it('streams multimodal responses with inline image data', async () => {
      const generateContentStream = vi.fn().mockResolvedValue({
        async *[Symbol.asyncIterator]() {
          yield {
            candidates: [{
              content: {
                parts: [{ text: '视觉' }],
              },
            }],
          }
          yield {
            candidates: [{
              content: {
                parts: [{ text: '结果' }],
              },
            }],
          }
          yield { usageMetadata }
        },
      })

      ;(adapter as any).createClient = () => ({
        models: {
          generateContentStream,
        },
      })

      const callbacks = {
        onToken: vi.fn(),
        onReasoningToken: vi.fn(),
        onComplete: vi.fn(),
        onError: vi.fn(),
      }

      await adapter.sendImageUnderstandingStream(imageRequest, mockConfig, callbacks)

      expect(generateContentStream).toHaveBeenCalledWith(
        expect.objectContaining({
          model: mockConfig.modelMeta.id,
          contents: [
            {
              role: 'user',
              parts: [
                { text: 'describe this image' },
                {
                  inlineData: {
                    mimeType: 'image/png',
                    data: 'ZmFrZQ==',
                  },
                },
              ],
            },
          ],
        }),
      )
      expect(callbacks.onToken).toHaveBeenCalledWith('视觉')
      expect(callbacks.onToken).toHaveBeenCalledWith('结果')
      expect(callbacks.onComplete).toHaveBeenCalledWith({
        content: '视觉结果',
        reasoning: undefined,
        metadata: { model: mockConfig.modelMeta.id, usage: expectedUsage }
      })
    })
  })

  describe('sendMessageStreamWithTools', () => {
    it('passes tools to Gemini and emits function calls through the public method', async () => {
      const generateContentStream = vi.fn().mockResolvedValue({
        async *[Symbol.asyncIterator]() {
          yield {
            text: 'Checking weather...',
            functionCalls: [
              {
                name: 'get_weather',
                args: { location: 'Tokyo' },
              },
            ],
          }
          yield { usageMetadata }
        },
      })
      ;(adapter as any).createClient = () => ({ models: { generateContentStream } })

      const tools = [
        {
          type: 'function' as const,
          function: {
            name: 'get_weather',
            description: 'Get current weather',
            parameters: {
              type: 'object',
              properties: { location: { type: 'string' } },
              required: ['location'],
            },
          },
        },
      ]
      const callbacks = {
        onToken: vi.fn(),
        onToolCall: vi.fn(),
        onComplete: vi.fn(),
        onError: vi.fn(),
      }

      await adapter.sendMessageStreamWithTools(mockMessages, mockConfig, tools, callbacks)

      expect(generateContentStream).toHaveBeenCalledWith(
        expect.objectContaining({
          model: mockConfig.modelMeta.id,
          config: expect.objectContaining({
            tools: [
              {
                functionDeclarations: [
                  expect.objectContaining({
                    name: 'get_weather',
                    description: 'Get current weather',
                  }),
                ],
              },
            ],
          }),
        })
      )
      expect(callbacks.onToken).toHaveBeenCalledWith('Checking weather...')
      expect(callbacks.onToolCall).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'function',
          function: {
            name: 'get_weather',
            arguments: JSON.stringify({ location: 'Tokyo' }),
          },
        })
      )
      expect(callbacks.onComplete).toHaveBeenCalledWith(
        expect.objectContaining({
          content: 'Checking weather...',
          toolCalls: [
            expect.objectContaining({
              type: 'function',
              function: {
                name: 'get_weather',
                arguments: JSON.stringify({ location: 'Tokyo' }),
              },
            }),
          ],
          metadata: { model: mockConfig.modelMeta.id, usage: expectedUsage },
        })
      )
      expect(callbacks.onError).not.toHaveBeenCalled()
    })
  })
});
