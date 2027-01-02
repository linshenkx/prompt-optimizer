import type {
  ITextAdapterRegistry,
  ITextProviderAdapter,
  TextProvider,
  TextModel,
  TextModelConfig
} from '../types';
import { AbstractAdapterRegistry } from '../../adapters/abstract-registry';
import { OpenAIAdapter } from './openai-adapter';
import { ChatGPTSubscriptionAdapter, CHATGPT_SUBSCRIPTION_PROVIDER, type ChatGPTSubscriptionSession } from './chatgpt-subscription-adapter';
import { isRunningInElectron } from '../../../utils/environment';
import { OpenAICompatibleAdapter } from './openai-compatible-adapter';
import { AnthropicAdapter } from './anthropic-adapter';
import { GeminiAdapter } from './gemini-adapter';
import { DeepseekAdapter } from './deepseek-adapter';
import { SiliconflowAdapter } from './siliconflow-adapter';
import { ZhipuAdapter } from './zhipu-adapter';
import { DashScopeAdapter } from './dashscope-adapter';
import { OpenRouterAdapter } from './openrouter-adapter';
import { ModelScopeAdapter } from './modelscope-adapter';
import { OllamaAdapter } from './ollama-adapter';
import { MagpieAdapter } from './magpie-adapter';
import { MinimaxAdapter } from './minimax-adapter';
import { CloudflareAdapter } from './cloudflare-adapter';
import { GrokAdapter } from './grok-adapter';
import { ChromeBuiltInAdapter } from './chrome-built-in-adapter';
import { VolcengineArkAdapter } from './volcengine-ark-adapter';
import { XiaomiMimoTokenPlanAdapter } from './xiaomi-mimo-token-plan-adapter';
import { RequestConfigError } from '../errors';

/**
 * 文本模型适配器注册表实现
 * 继承抽象基类，提供文本模型特定的实现
 */
export class TextAdapterRegistry
  extends AbstractAdapterRegistry<
    ITextProviderAdapter,
    TextProvider,
    TextModel,
    TextModelConfig
  >
  implements ITextAdapterRegistry
{
  constructor(subscription?: ChatGPTSubscriptionSession) {
    super();
    if (subscription || isRunningInElectron()) {
      this.adapters.set(CHATGPT_SUBSCRIPTION_PROVIDER, new ChatGPTSubscriptionAdapter(subscription));
    }
  }

  protected createUnknownProviderError(providerId: string): Error {
    return new RequestConfigError(
      `Unknown ${this.getProviderTypeDescription()}: ${providerId}`,
    );
  }

  protected createDynamicModelUnsupportedError(provider: TextProvider): Error {
    return new RequestConfigError(
      `${provider.name} does not support dynamic model fetching`,
    );
  }

  /**
   * 初始化并注册所有适配器
   */
  protected initializeAdapters(): void {
    // 注册适配器
    const openaiAdapter = new OpenAIAdapter();
    const openaiCompatibleAdapter = new OpenAICompatibleAdapter();
    const deepseekAdapter = new DeepseekAdapter();
    const siliconflowAdapter = new SiliconflowAdapter();
    const zhipuAdapter = new ZhipuAdapter();
    const anthropicAdapter = new AnthropicAdapter();
    const geminiAdapter = new GeminiAdapter();
    const dashscopeAdapter = new DashScopeAdapter();
    const openrouterAdapter = new OpenRouterAdapter();
    const modelscopeAdapter = new ModelScopeAdapter();
    const ollamaAdapter = new OllamaAdapter();
    const minimaxAdapter = new MinimaxAdapter();
    const cloudflareAdapter = new CloudflareAdapter();
    const grokAdapter = new GrokAdapter();
    const chromeBuiltInAdapter = new ChromeBuiltInAdapter();
    const volcengineArkAdapter = new VolcengineArkAdapter();
    const xiaomiMimoTokenPlanAdapter = new XiaomiMimoTokenPlanAdapter();

    this.adapters.set('openai', openaiAdapter);
    this.adapters.set('openai-compatible', openaiCompatibleAdapter);
    this.adapters.set('deepseek', deepseekAdapter);
    this.adapters.set('siliconflow', siliconflowAdapter);
    this.adapters.set('zhipu', zhipuAdapter);
    this.adapters.set('anthropic', anthropicAdapter);
    this.adapters.set('gemini', geminiAdapter);
    this.adapters.set('dashscope', dashscopeAdapter);
    this.adapters.set('openrouter', openrouterAdapter);
    this.adapters.set('modelscope', modelscopeAdapter);
    this.adapters.set('ollama', ollamaAdapter);
    this.adapters.set('magpie', new MagpieAdapter());
    this.adapters.set('minimax', minimaxAdapter);
    this.adapters.set('cloudflare', cloudflareAdapter);
    this.adapters.set('grok', grokAdapter);
    this.adapters.set('chrome-built-in', chromeBuiltInAdapter);
    this.adapters.set('volcengine-ark', volcengineArkAdapter);
    this.adapters.set('xiaomi-mimo-token-plan', xiaomiMimoTokenPlanAdapter);

    // 预加载静态模型缓存
    this.preloadStaticModels();
  }

  /**
   * 从适配器获取 Provider 元数据
   */
  protected getProviderFromAdapter(adapter: ITextProviderAdapter): TextProvider {
    return adapter.getProvider();
  }

  /**
   * 从适配器获取静态模型列表
   */
  protected getModelsFromAdapter(adapter: ITextProviderAdapter): TextModel[] {
    return adapter.getModels();
  }

  /**
   * 调用适配器的异步模型获取方法
   */
  protected async getModelsAsyncFromAdapter(
    adapter: ITextProviderAdapter,
    config: TextModelConfig
  ): Promise<TextModel[]> {
    if (!adapter.getModelsAsync) {
      const provider = adapter.getProvider();
      throw new RequestConfigError(
        `Adapter ${provider.name} does not implement getModelsAsync method`,
      );
    }
    return await adapter.getModelsAsync(config);
  }

  /**
   * 获取错误消息的提供商类型描述
   */
  protected getProviderTypeDescription(): string {
    return 'text model provider';
  }
}

/**
 * 工厂函数：创建 TextAdapterRegistry 实例
 */
export const createTextAdapterRegistry = () => new TextAdapterRegistry();
