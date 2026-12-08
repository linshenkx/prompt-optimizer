import type { RuntimeModelSelection } from '../model/runtime-selection';
import type { TextModelConfig } from '../model/types';
import type { VideoUnderstandingRequest } from './types';
import { runIpcStream } from '../../utils/ipc-stream';
import { ILLMService, Message, StreamHandlers, LLMResponse, ModelOption, ToolDefinition } from './types';
import { safeSerializeForIPC } from '../../utils/ipc-serialization';
import { InitializationError } from './errors';

/**
 * Electron环境下的LLM服务代理
 * 通过IPC调用主进程中的真实LLMService实例
 */
export class ElectronLLMProxy implements ILLMService {
  private electronAPI: NonNullable<Window['electronAPI']>;

  constructor() {
    // 验证Electron环境
    if (typeof window === 'undefined' || !window.electronAPI) {
      throw new InitializationError('ElectronLLMProxy can only be used in Electron renderer process');
    }
    this.electronAPI = window.electronAPI;
  }

  async testConnection(
    provider: string,
    draft?: Pick<RuntimeModelSelection, 'modelId' | 'paramOverrides'> & {
      connectionConfig?: TextModelConfig['connectionConfig'];
    }
  ): Promise<void> {
    await this.electronAPI.llm.testConnection(provider, draft && safeSerializeForIPC(draft));
  }

  async sendVideoUnderstanding(request: VideoUnderstandingRequest, modelKey: string): Promise<LLMResponse> {
    return this.electronAPI.llm.sendVideoUnderstanding(request, modelKey);
  }

  async sendMessage(messages: Message[], provider: string): Promise<string> {
    // 自动序列化，防止Vue响应式对象IPC传递错误
    const safeMessages = safeSerializeForIPC(messages);
    return this.electronAPI.llm.sendMessage(safeMessages, provider);
  }

  async sendMessageStructured(messages: Message[], provider: string): Promise<LLMResponse> {
    // 自动序列化，防止Vue响应式对象IPC传递错误
    const safeMessages = safeSerializeForIPC(messages);
    return this.electronAPI.llm.sendMessageStructured(safeMessages, provider);
  }

  async sendMessageStream(
    messages: Message[],
    provider: string,
    callbacks: StreamHandlers,
    selection?: RuntimeModelSelection
  ): Promise<void> {
    // 自动序列化，防止Vue响应式对象IPC传递错误
    const safeMessages = safeSerializeForIPC(messages);

    // 适配回调接口：StreamHandlers 使用 onToken，而 preload 期望的是 onContent
    await runIpcStream(callbacks, async handlers => {
const adaptedCallbacks = {
      onStart: handlers.onStart,
      onContent: handlers.onToken,  // 映射 onToken -> onContent
      onThinking: handlers.onReasoningToken || (() => {}),  // 映射推理流
      onFinish: (response?: LLMResponse) => handlers.onComplete(response),  // 映射完成回调
      onError: handlers.onError
    };

    await this.electronAPI.llm.sendMessageStream(safeMessages, provider, adaptedCallbacks, selection ? safeSerializeForIPC(selection) : undefined);

}, this.electronAPI.cancelStream);
}

  async sendMessageStreamWithTools(
    messages: Message[],
    provider: string,
    tools: ToolDefinition[],
    callbacks: StreamHandlers
  ): Promise<void> {
    // 自动序列化，防止Vue响应式对象IPC传递错误
    const safeMessages = safeSerializeForIPC(messages);
    const safeTools = safeSerializeForIPC(tools);

    // 适配回调接口：StreamHandlers 使用 onToken/onToolCall，而 preload 期望相应的回调
    await runIpcStream(callbacks, async handlers => {
const adaptedCallbacks = {
      onStart: handlers.onStart,
      onContent: handlers.onToken,  // 映射 onToken -> onContent
      onThinking: handlers.onReasoningToken || (() => {}),  // 映射推理流
      onToolCall: handlers.onToolCall || (() => {}),  // 🆕 映射工具调用回调
      onFinish: (response?: LLMResponse) => handlers.onComplete(response),  // 映射完成回调
      onError: handlers.onError
    };

    // Prefer the dedicated tools-capable streaming channel when available.
    const maybe = this.electronAPI.llm.sendMessageStreamWithTools;
    if (typeof maybe === 'function') {
      await maybe(safeMessages, provider, safeTools, adaptedCallbacks);
      return;
    }

    // Back-compat fallback (older preload/main): stream without tool-call events.
    await this.electronAPI.llm.sendMessageStream(safeMessages, provider, adaptedCallbacks);

}, this.electronAPI.cancelStream);
}

  async fetchModelList(
    provider: string,
    customConfig?: Partial<any>
  ): Promise<ModelOption[]> {
    // 自动序列化，防止Vue响应式对象IPC传递错误
    const safeCustomConfig = customConfig ? safeSerializeForIPC(customConfig) : customConfig;
    return this.electronAPI.llm.fetchModelList(provider, safeCustomConfig);
  }
}
