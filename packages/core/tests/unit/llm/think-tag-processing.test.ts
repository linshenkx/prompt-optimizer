import { describe, it, expect, vi } from 'vitest';
import { AnthropicAdapter } from '../../../src/services/llm/adapters/anthropic-adapter';
import { OpenAIAdapter } from '../../../src/services/llm/adapters/openai-adapter';

describe('Think标签处理测试', () => {

  describe('流式处理', () => {
    it('应该能正确处理流式think标签：开始标签 -> 推理内容 -> 结束标签 -> 正文', () => {
      const adapter = new OpenAIAdapter();

      const mockCallbacks = {
        onToken: vi.fn(),
        onReasoningToken: vi.fn(),
        onComplete: vi.fn(),
        onError: vi.fn()
      };

      const thinkState = { isInThinkMode: false, buffer: '' };

      // 模拟流式处理：分多个chunk接收
      // Chunk 1: 开始标签
      (adapter as any).processStreamContentWithThinkTags('<think>', mockCallbacks, thinkState);

      // Chunk 2: 推理内容第一部分
      (adapter as any).processStreamContentWithThinkTags('我需要思考', mockCallbacks, thinkState);

      // Chunk 3: 推理内容第二部分
      (adapter as any).processStreamContentWithThinkTags('这个问题', mockCallbacks, thinkState);

      // Chunk 4: 结束标签
      (adapter as any).processStreamContentWithThinkTags('</think>', mockCallbacks, thinkState);

      // Chunk 5: 正文内容
      (adapter as any).processStreamContentWithThinkTags('这是最终答案', mockCallbacks, thinkState);

      // 验证推理内容被正确分离
      expect(mockCallbacks.onReasoningToken).toHaveBeenCalledWith('我需要思考');
      expect(mockCallbacks.onReasoningToken).toHaveBeenCalledWith('这个问题');

      // 验证正文内容被正确发送
      expect(mockCallbacks.onToken).toHaveBeenCalledWith('这是最终答案');

      // 验证没有将标签内容发送到主流
      expect(mockCallbacks.onToken).not.toHaveBeenCalledWith('<think>');
      expect(mockCallbacks.onToken).not.toHaveBeenCalledWith('</think>');
    });

    it('应该能处理单个chunk包含完整think标签的情况', () => {
      const adapter = new OpenAIAdapter();

      const mockCallbacks = {
        onToken: vi.fn(),
        onReasoningToken: vi.fn(),
        onComplete: vi.fn(),
        onError: vi.fn()
      };

      const thinkState = { isInThinkMode: false, buffer: '' };

      // 单个chunk包含完整的think标签
      (adapter as any).processStreamContentWithThinkTags(
        '前面内容<think>推理过程</think>后面内容',
        mockCallbacks,
        thinkState
      );

      expect(mockCallbacks.onToken).toHaveBeenCalledWith('前面内容');
      expect(mockCallbacks.onReasoningToken).toHaveBeenCalledWith('推理过程');
      expect(mockCallbacks.onToken).toHaveBeenCalledWith('后面内容');
    });

    it('应该能处理跨chunk的think标签', () => {
      const adapter = new OpenAIAdapter();

      const mockCallbacks = {
        onToken: vi.fn(),
        onReasoningToken: vi.fn(),
        onComplete: vi.fn(),
        onError: vi.fn()
      };

      const thinkState = { isInThinkMode: false, buffer: '' };

      // Chunk 1: 包含开始标签的一部分
      (adapter as any).processStreamContentWithThinkTags('前面<thi', mockCallbacks, thinkState);

      // Chunk 2: 完成开始标签并开始推理内容
      (adapter as any).processStreamContentWithThinkTags('nk>推理开始', mockCallbacks, thinkState);

      // Chunk 3: 推理内容和部分结束标签
      (adapter as any).processStreamContentWithThinkTags('推理结束</thi', mockCallbacks, thinkState);

      // Chunk 4: 完成结束标签并开始正文
      (adapter as any).processStreamContentWithThinkTags('nk>正文内容', mockCallbacks, thinkState);

      expect(mockCallbacks.onToken).toHaveBeenCalledWith('前面');
      expect(mockCallbacks.onReasoningToken).toHaveBeenCalledWith('推理开始');
      expect(mockCallbacks.onReasoningToken).toHaveBeenCalledWith('推理结束');
      expect(mockCallbacks.onToken).toHaveBeenCalledWith('正文内容');
    });

    it('应该能处理没有推理回调的流式情况', () => {
      const adapter = new OpenAIAdapter();

      const mockCallbacks = {
        onToken: vi.fn(),
        onComplete: vi.fn(),
        onError: vi.fn()
        // 注意：没有 onReasoningToken
      };

      const thinkState = { isInThinkMode: false, buffer: '' };

      (adapter as any).processStreamContentWithThinkTags(
        '<think>推理过程</think>正文内容',
        mockCallbacks,
        thinkState
      );

      // 当没有推理回调时，think标签内容被过滤，只返回正文
      expect(mockCallbacks.onToken).toHaveBeenCalledWith('正文内容');
    });
  });

  describe('流结束时的剩余内容', () => {
    const createCallbacks = () => {
      const output = { content: '', reasoning: '' };
      return {
        output,
        onToken: (token: string) => { output.content += token; },
        onReasoningToken: (token: string) => { output.reasoning += token; },
        onComplete: vi.fn(),
        onError: vi.fn()
      };
    };
    const messages = [{ role: 'user' as const, content: 'hi' }];
    const imageRequest = { userPrompt: 'hi', images: [{ b64: 'aGk=', mimeType: 'image/png' }] };
    const createConfig = (adapter: OpenAIAdapter | AnthropicAdapter, requestStyle?: string) => ({
      id: 'test',
      name: 'test',
      enabled: true,
      providerMeta: adapter.getProvider(),
      modelMeta: adapter.buildDefaultModel('test-model'),
      connectionConfig: { apiKey: 'test', ...(requestStyle ? { requestStyle } : {}) },
      paramOverrides: {}
    }) as any;
    const send = (adapter: OpenAIAdapter | AnthropicAdapter, mode: string, config: any, callbacks: any) => {
      if (mode === 'image') return adapter.sendImageUnderstandingStream(imageRequest, config, callbacks);
      if (mode === 'tools') return adapter.sendMessageStreamWithTools(messages, config, [], callbacks);
      return adapter.sendMessageStream(messages, config, callbacks);
    };

    const cases = [
      { chunks: ['if a ', '<'], content: 'if a <', reasoning: '' },
      { chunks: ['use <th'], content: 'use <th', reasoning: '' },
      { chunks: ['<think>a </'], content: '', reasoning: 'a </' }
    ];

    it.each(['chat', 'tools', 'image', 'responses'])('OpenAI (%s) 不应丢弃末尾类似标签的文本', async (mode) => {
      for (const { chunks, content, reasoning } of cases) {
        const adapter = new OpenAIAdapter();
        const create = async () => (async function* () {
          for (const text of chunks) {
            yield mode === 'responses'
              ? { type: 'response.output_text.delta', delta: text }
              : { choices: [{ delta: { content: text } }] };
          }
        })();
        vi.spyOn(adapter as any, 'createOpenAIInstance').mockReturnValue({ chat: { completions: { create } }, responses: { create } });

        const callbacks = createCallbacks();
        await send(adapter, mode, createConfig(adapter, mode === 'responses' ? 'responses' : undefined), callbacks);

        expect(callbacks.output).toEqual({ content, reasoning });
        expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
      }
    });

    it.each(['chat', 'tools', 'image'])('Anthropic (%s) 不应丢弃末尾类似标签的文本', async (mode) => {
      for (const { chunks, content, reasoning } of cases) {
        const adapter = new AnthropicAdapter();
        const textHandlers: Array<(text: string) => void> = [];
        const stream = {
          on: (event: string, handler: (text: string) => void) => {
            if (event === 'text') textHandlers.push(handler);
            return stream;
          },
          finalMessage: async () => {
            for (const text of chunks) textHandlers.forEach(handler => handler(text));
            return { content: [{ type: 'text', text: chunks.join('') }], model: 'test-model', stop_reason: 'end_turn' };
          }
        };
        vi.spyOn(adapter as any, 'createClient').mockReturnValue({ messages: { stream: async () => stream } });

        const callbacks = createCallbacks();
        await send(adapter, mode, createConfig(adapter), callbacks);

        expect(callbacks.output).toEqual({ content, reasoning });
        expect(callbacks.onComplete).toHaveBeenCalledTimes(1);
      }
    });
  });
});
