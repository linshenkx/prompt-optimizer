import { resolveRuntimeTextModel, type RuntimeModelSelection } from '../model/runtime-selection';
import type {
  ILLMService,
  Message,
  StreamHandlers,
  LLMResponse,
  VideoUnderstandingRequest,
  ModelOption,
  ToolDefinition,
  TextModel,
  TextConnectionTestDraft,
  ITextAdapterRegistry
} from './types';
import type { TextModelConfig, ModelConfig } from '../model/types';
import type { ModelManager } from '../model/manager';
import { resolveTextModelMetadata } from '../model/metadata-resolver';
import { validateTextModelConfig as validateTextModelDraftConfig } from '../model/validation';
import { APIError, ModelConfigError, RequestConfigError } from './errors';
import { toolMessageFields } from './messages';
import { isRunningInElectron } from '../../utils/environment';
import { CHATGPT_SUBSCRIPTION_PROVIDER } from './adapters/chatgpt-subscription-adapter';
import { ElectronLLMProxy } from './electron-proxy';
import { TextAdapterRegistry } from './adapters/registry';
import { mergeOverrides, splitOverridesBySchema } from '../model/parameter-utils';

/**
 * LLM服务实现 - 基于 Adapter 架构
 */
export class LLMService implements ILLMService {
  private registry: ITextAdapterRegistry;

  constructor(
    private modelManager: Pick<ModelManager, 'getModel'>,
    registry?: ITextAdapterRegistry
  ) {
    this.registry = registry ?? new TextAdapterRegistry();
  }

  /**
   * 验证消息格式
   */
  private validateMessages(messages: Message[]): void {
    if (!Array.isArray(messages)) {
      throw new RequestConfigError('Messages must be an array');
    }
    if (messages.length === 0) {
      throw new RequestConfigError('Messages array cannot be empty');
    }
    messages.forEach(msg => {
      if (!msg.role || (!msg.content && !toolMessageFields(msg))) {
        throw new RequestConfigError('Invalid message format: missing required fields');
      }
      if (!['system', 'user', 'assistant', 'tool'].includes(msg.role)) {
        throw new RequestConfigError(`Unsupported message role: ${msg.role}`);
      }
      if (typeof msg.content !== 'string') {
        throw new RequestConfigError('Message content must be a string');
      }
    });
  }

  /**
   * 验证模型配置
   */
  private validateModelConfig(
    modelConfig: TextModelConfig,
    options: { allowDisabled?: boolean } = {}
  ): void {
    if (!modelConfig) {
      throw new RequestConfigError('Model config cannot be empty');
    }
    if (!modelConfig.providerMeta || !modelConfig.providerMeta.id) {
      throw new RequestConfigError('Model provider metadata cannot be empty');
    }
    if (!modelConfig.modelMeta || !modelConfig.modelMeta.id) {
      throw new RequestConfigError('Model metadata cannot be empty');
    }
    // Default behavior: disabled models cannot be used for normal requests.
    // Connection testing is allowed to bypass this check (align with image model test behavior).
    if (!options.allowDisabled && !modelConfig.enabled) {
      throw new RequestConfigError('Model is not enabled');
    }
  }

  /**
   * 发送消息（结构化格式）
   */
  async sendMessageStructured(messages: Message[], provider: string): Promise<LLMResponse> {
    try {
      if (!provider) {
        throw new RequestConfigError('Model provider cannot be empty');
      }

      const modelConfig = await this.modelManager.getModel(provider);
      if (!modelConfig) {
        throw new RequestConfigError(`Model ${provider} not found`);
      }

      this.validateModelConfig(modelConfig);
      this.validateMessages(messages);

      // 通过 Registry 获取 Adapter
      const adapter = this.registry.getAdapter(modelConfig.providerMeta.id);

      const runtimeConfig = this.prepareRuntimeConfig(modelConfig);

      // 使用 Adapter 发送消息
      return await adapter.sendMessage(messages, runtimeConfig);

    } catch (error: any) {
      if (error instanceof RequestConfigError || error instanceof APIError || error?.code?.startsWith?.('chatgptSubscription.')) {
        throw error;
      }
      throw new APIError(`Failed to send message: ${error.message}`);
    }
  }

  /**
   * 发送消息（传统格式，只返回主要内容）
   */
  async sendMessage(messages: Message[], provider: string): Promise<string> {
    const response = await this.sendMessageStructured(messages, provider);
    
    // 只返回主要内容，不包含推理内容
    // 如果需要推理内容，请使用 sendMessageStructured 方法
    return response.content;
  }

  /**
   * 发送消息（流式,支持结构化和传统格式）
   */
  async sendMessageStream(
    messages: Message[],
    provider: string,
    callbacks: StreamHandlers,
    selection?: RuntimeModelSelection
  ): Promise<void> {
    try {
      this.validateMessages(messages);

      const snapshot = selection?.configSnapshot;
      const modelConfig = snapshot?.providerMeta?.id === CHATGPT_SUBSCRIPTION_PROVIDER
        ? await this.modelManager.getModel(snapshot.id)
        : snapshot ?? await this.modelManager.getModel(provider);
      if (!modelConfig) {
        throw new RequestConfigError(`Model ${provider} not found`);
      }

      this.validateModelConfig(modelConfig);

      // 通过 Registry 获取 Adapter
      const adapter = this.registry.getAdapter(modelConfig.providerMeta.id);

      const chosen = snapshot?.providerMeta?.id === CHATGPT_SUBSCRIPTION_PROVIDER
        ? { modelId: selection?.modelId || snapshot.modelMeta.id, paramOverrides: selection?.paramOverrides ?? snapshot.paramOverrides }
        : selection;
      const runtimeConfig = this.prepareRuntimeConfig(chosen?.modelId ? resolveRuntimeTextModel(modelConfig, chosen, this.registry) : modelConfig);

      // 使用 Adapter 发送流式消息
      await adapter.sendMessageStream(messages, runtimeConfig, callbacks);

    } catch (error) {
      console.error('Stream request failed:', error);
      callbacks.onError(error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  /**
   * 发送消息（流式,支持工具调用）
   * 🆕 支持工具调用的流式消息发送
   */
  async sendMessageStreamWithTools(
    messages: Message[],
    provider: string,
    tools: ToolDefinition[],
    callbacks: StreamHandlers
  ): Promise<void> {
    try {
      this.validateMessages(messages);

      const modelConfig = await this.modelManager.getModel(provider);
      if (!modelConfig) {
        throw new RequestConfigError(`Model ${provider} not found`);
      }

      this.validateModelConfig(modelConfig);

      // 通过 Registry 获取 Adapter
      const adapter = this.registry.getAdapter(modelConfig.providerMeta.id);

      const runtimeConfig = this.prepareRuntimeConfig(modelConfig);

      // 使用 Adapter 发送带工具的流式消息
      await adapter.sendMessageStreamWithTools(messages, runtimeConfig, tools, callbacks);

    } catch (error) {
      console.error('Stream request with tools failed:', error);
      callbacks.onError(error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }


  /**
   * 测试连接（支持传入内存草稿，无需提前落盘）
   */
  async testConnection(
    provider: string,
    draft?: TextConnectionTestDraft
  ): Promise<void> {
    try {
      if (!provider) {
        throw new RequestConfigError('Model provider cannot be empty');
      }

      const draftProviderId = draft?.providerId?.trim() || undefined;
      if (draft?.skipStoredLookup && !draft.connectionConfig) {
        throw new RequestConfigError('connectionConfig is required when skipStoredLookup is enabled');
      }

      const storedConfig = draft?.skipStoredLookup
        ? undefined
        : await this.modelManager.getModel(provider);

      if (
        draftProviderId &&
        storedConfig &&
        storedConfig.providerMeta.id !== draftProviderId &&
        !draft?.connectionConfig
      ) {
        throw new RequestConfigError(
          `Cannot switch test provider from '${storedConfig.providerMeta.id}' to '${draftProviderId}' without connectionConfig`
        );
      }

      const isFullConnectionDraft = draft?.connectionConfig !== undefined;
      const shouldBuildTransientFromAdapter = Boolean(
        isFullConnectionDraft &&
        (!storedConfig || (draftProviderId && storedConfig.providerMeta.id !== draftProviderId))
      );

      let baseConfig: TextModelConfig | undefined = storedConfig;
      if (shouldBuildTransientFromAdapter && draft?.connectionConfig) {
        const targetProviderId = draftProviderId || provider;
        const adapter = this.registry.getAdapter(targetProviderId);
        const providerMeta = adapter.getProvider();
        const adapterModels = adapter.getModels();
        const requestedModelId = draft.modelId?.trim();
        const matchedModel = requestedModelId
          ? adapterModels.find((item) => item.id === requestedModelId) ?? adapter.buildDefaultModel(requestedModelId)
          : adapterModels[0] ?? adapter.buildDefaultModel(targetProviderId);
        baseConfig = {
          id: provider,
          name: providerMeta.name,
          enabled: false,
          providerId: providerMeta.id,
          modelId: matchedModel.id,
          providerMeta,
          modelMeta: matchedModel,
          connectionConfig: { ...draft.connectionConfig },
          paramOverrides: draft.paramOverrides ? { ...draft.paramOverrides } : {},
        };
      }
      if (!baseConfig) {
        throw new RequestConfigError(`Model ${provider} not found`);
      }

      let testConfig: TextModelConfig;
      if (isFullConnectionDraft && draft?.connectionConfig) {
        // Full API editor / quick-setup draft: use saved-model metadata & parameter preparation
        // (preserving custom body parameters like `paramOverrides.headers`) and enforce the same
        // save-time parameter validation before sending any network request.
        const targetProviderId = draftProviderId || baseConfig.providerId || baseConfig.providerMeta.id;
        const targetModelId = draft.modelId?.trim() || baseConfig.modelMeta.id;
        const metadata = resolveTextModelMetadata({
          providerId: targetProviderId,
          modelId: targetModelId,
          registry: this.registry,
          existingProviderMeta: baseConfig.providerMeta,
          existingModelMeta: baseConfig.modelMeta,
        });
        testConfig = {
          ...baseConfig,
          ...metadata,
          providerId: metadata.providerMeta.id,
          modelId: metadata.modelMeta.id,
          connectionConfig: { ...draft.connectionConfig },
          paramOverrides:
            draft.paramOverrides !== undefined
              ? { ...draft.paramOverrides }
              : { ...(baseConfig.paramOverrides ?? {}) },
          customParamOverrides:
            draft.paramOverrides !== undefined ? undefined : baseConfig.customParamOverrides,
        };
        validateTextModelDraftConfig(testConfig, {
          previousConfig: storedConfig,
          registry: this.registry,
        });
      } else if (draft !== undefined) {
        // Runtime / subscription draft (e.g. ChatGPT subscription editor or explicit `{}`):
        // resolve through RuntimeModelSelection while clearing removed overrides.
        testConfig = resolveRuntimeTextModel(
          { ...baseConfig, paramOverrides: {}, customParamOverrides: undefined },
          draft,
          this.registry
        );
      } else {
        testConfig = baseConfig;
      }

      // Align with image model connection testing: allow testing even if the model is disabled.
      this.validateModelConfig(testConfig, { allowDisabled: true });

      // 发送一个简单的测试消息
      const testMessages: Message[] = [
        {
          role: 'user',
          content: 'Please reply ok'
        }
      ];

      this.validateMessages(testMessages);

      // Send directly through the adapter to avoid the normal "enabled" constraint.
      const adapter = this.registry.getAdapter(testConfig.providerMeta.id);
      const runtimeConfig = this.prepareRuntimeConfig(testConfig);
      await adapter.sendMessage(testMessages, runtimeConfig);

    } catch (error: any) {
      if (
        error instanceof RequestConfigError ||
        error instanceof APIError ||
        error instanceof ModelConfigError ||
        error?.code?.startsWith?.('chatgptSubscription.')
      ) {
        throw error;
      }
      throw new APIError(`Connection test failed: ${error.message}`);
    }
  }

  /**
   * 获取模型列表，以下拉选项格式返回
   * @param provider 提供商标识
   * @param customConfig 自定义配置（可选）
   */
  async fetchModelList(
    provider: string,
    customConfig?: Partial<TextModelConfig> | Partial<ModelConfig>
  ): Promise<ModelOption[]> {
    try {
      const configId = provider === CHATGPT_SUBSCRIPTION_PROVIDER && customConfig && 'id' in customConfig
        ? customConfig.id : provider;
      const baseConfig = configId ? await this.modelManager.getModel(configId) : undefined;
      if (baseConfig?.providerId === CHATGPT_SUBSCRIPTION_PROVIDER) {
        return (baseConfig.availableModels ?? []).map(model => ({ value: model.id, label: model.name }));
      }
      if (provider === CHATGPT_SUBSCRIPTION_PROVIDER) return [];
      const modelConfig = await this.buildEffectiveModelConfig(provider, baseConfig, customConfig);

      // 使用 Registry 获取模型列表
      const providerId = modelConfig.providerMeta.id;
      let models: TextModel[] = [];

      // NOTE: Registry.getModels() will silently fall back to static models when dynamic fetch fails.
      // For explicit "fetch model list" actions, we want to surface the failure so UI can avoid
      // misleading "success" toasts and optionally fall back with a warning.
      if (this.registry.supportsDynamicModels(providerId)) {
        const dynamicModels = await this.registry.getDynamicModels(providerId, modelConfig);

        const staticModels = this.registry.getStaticModels(providerId);
        const dynamicIds = new Set(dynamicModels.map((m) => m.id));

        // Merge static + dynamic for completeness; dynamic wins.
        models = [
          ...dynamicModels,
          ...staticModels.filter((m) => !dynamicIds.has(m.id))
        ];
      } else {
        models = this.registry.getStaticModels(providerId);
      }

      // 转换为选项格式
      return models.map(model => ({
        value: model.id,
        label: model.name
      }));
    } catch (error: any) {
      console.error('Failed to fetch model list:', error);
      if (error instanceof RequestConfigError || error instanceof APIError) {
        throw error;
      }
      throw new APIError(`Failed to fetch model list: ${error.message}`);
    }
  }

  async sendVideoUnderstanding(request: VideoUnderstandingRequest, modelKey: string): Promise<LLMResponse> {
    const modelConfig = await this.modelManager.getModel(modelKey)
    if (!modelConfig) throw new RequestConfigError(`Model ${modelKey} not found`)
    this.validateModelConfig(modelConfig)
    const adapter = this.registry.getAdapter(modelConfig.providerMeta.id)
    return adapter.sendVideoUnderstanding(request, this.prepareRuntimeConfig(modelConfig))
  }

  private prepareRuntimeConfig(modelConfig: TextModelConfig): TextModelConfig {
    const schema = modelConfig.modelMeta?.parameterDefinitions ?? [];

    // 合并参数：支持旧格式的 customParamOverrides（向后兼容）
    // 优先级：requestOverrides > customOverrides
    // requestOverrides 包含当前 paramOverrides（可能已合并或未合并）
    // customOverrides 确保旧数据的自定义参数不丢失
    const mergedOverrides = mergeOverrides({
      schema,
      includeDefaults: false,
      customOverrides: modelConfig.customParamOverrides,  // 🔧 兼容旧格式：自定义参数
      requestOverrides: modelConfig.paramOverrides        // 当前参数（包含内置 + 可能已合并的自定义）
    });

    return {
      ...modelConfig,
      paramOverrides: mergedOverrides
    };
  }

  /**
   * 构建用于获取模型列表的有效模型配置
   * 支持 TextModelConfig 与 传统 ModelConfig 两种输入结构
   */
  private async buildEffectiveModelConfig(
    provider: string,
    baseConfig?: TextModelConfig | null,
    customConfig?: Partial<TextModelConfig> | Partial<ModelConfig>
  ): Promise<TextModelConfig> {
    const customTextConfig = isTextConfigLike(customConfig) ? customConfig : undefined;
    const customLegacyConfig = isLegacyConfigLike(customConfig) ? customConfig : undefined;

    const providerId = (
      customTextConfig?.providerMeta?.id ??
      normalizeLegacyProviderId(customLegacyConfig?.provider) ??
      baseConfig?.providerMeta.id ??
      provider
    ).toLowerCase();
    const baseProviderId = baseConfig?.providerMeta.id?.toLowerCase();

    const adapter = this.registry.getAdapter(providerId);

    const desiredModelId = (
      customTextConfig?.modelMeta?.id ??
      customLegacyConfig?.defaultModel ??
      (baseProviderId === providerId ? baseConfig?.modelMeta.id : undefined) ??
      adapter.getModels()[0]?.id ??
      providerId
    );

    const { providerMeta, modelMeta } = resolveTextModelMetadata({
      providerId,
      modelId: desiredModelId,
      registry: this.registry,
      existingProviderMeta: customTextConfig?.providerMeta ?? (baseProviderId === providerId ? baseConfig?.providerMeta : undefined),
      existingModelMeta: customTextConfig?.modelMeta ?? (baseProviderId === providerId ? baseConfig?.modelMeta : undefined)
    });

    const connectionConfig = {
      ...(baseConfig?.connectionConfig ?? {}),
      ...(customTextConfig?.connectionConfig ?? {})
    };

    if (customLegacyConfig?.apiKey) {
      connectionConfig.apiKey = customLegacyConfig.apiKey;
    }
    if (customLegacyConfig?.baseURL) {
      connectionConfig.baseURL = customLegacyConfig.baseURL;
    }
    if (!connectionConfig.baseURL && providerMeta.defaultBaseURL) {
      connectionConfig.baseURL = providerMeta.defaultBaseURL;
    }

    const schema = modelMeta.parameterDefinitions ?? [];
    const legacySplit = splitOverridesBySchema(schema, customLegacyConfig?.llmParams ?? {});
    const combinedBuiltIn = {
      ...(baseConfig?.paramOverrides ?? {}),
      ...(customTextConfig?.paramOverrides ?? {}),
      ...legacySplit.builtIn
    };
    const combinedCustom = {
      ...(baseConfig?.customParamOverrides ?? {}),
      ...(customTextConfig?.customParamOverrides ?? {}),
      ...legacySplit.custom
    };

    return {
      id: baseConfig?.id ?? provider,
      name: customTextConfig?.name ?? customLegacyConfig?.name ?? baseConfig?.name ?? providerMeta.name,
      enabled: baseConfig?.enabled ?? (customTextConfig?.enabled ?? true),
      providerMeta,
      modelMeta,
      connectionConfig,
      paramOverrides: combinedBuiltIn,
      customParamOverrides: combinedCustom
    };
  }

}

/**
 * 创建LLM服务实例的工厂函数
 * @param modelManager 模型管理器实例
 * @returns LLM服务实例
 */
export function createLLMService(modelManager: ModelManager, registry?: ITextAdapterRegistry): ILLMService {
  // 在Electron环境中，返回代理实例
  if (isRunningInElectron()) {
    console.log('[LLM Service Factory] Electron environment detected, using proxy.');
    return new ElectronLLMProxy();
  }

  // 返回注入了 Registry 的 LLMService 实例
  return new LLMService(modelManager, registry);
}

type LegacyLike = Partial<ModelConfig> & Record<string, unknown>

/**
 * 辅助方法: 判断是否为TextModelConfig结构
 */
function isTextConfigLike(config?: Partial<TextModelConfig> | Partial<ModelConfig>): config is Partial<TextModelConfig> {
  return !!config && typeof config === 'object' && 'providerMeta' in config;
}

/**
 * 辅助方法: 判断是否为传统ModelConfig结构
 */
function isLegacyConfigLike(config?: Partial<TextModelConfig> | Partial<ModelConfig>): config is LegacyLike {
  return !!config && typeof config === 'object' && (
    'provider' in config || 'defaultModel' in config || 'baseURL' in config
  );
}

function normalizeLegacyProviderId(provider?: string): string | undefined {
  if (!provider) {
    return undefined;
  }
  return provider === 'custom' ? 'openai-compatible' : provider;
}
