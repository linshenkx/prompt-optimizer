import Anthropic from '@anthropic-ai/sdk'
import { AbstractTextProviderAdapter } from './abstract-adapter'
import { APIError, RequestConfigError } from '../errors'
import { isLocalServiceAddress } from '../local-service-models'
import { normalizeAnthropicUsage } from '../usage'
import type {
  TextProvider,
  TextModel,
  TextModelConfig,
  Message,
  ImageUnderstandingRequest,
  VideoUnderstandingRequest,
  LLMResponse,
  StreamHandlers,
  ParameterDefinition,
  ToolCall,
  ToolDefinition
} from '../types'

// Anthropic 建议对于非流式请求使用较小的 max_tokens 值
// 过大的值可能触发 "Streaming is required for operations that may take longer than 10 minutes" 错误
// 参考: https://github.com/anthropics/anthropic-sdk-typescript#long-requests
const DEFAULT_MAX_TOKENS = 8192

/**
 * Anthropic 官方 SDK 适配器实现
 * 使用 @anthropic-ai/sdk 包提供官方支持
 *
 * 职责：
 * - 封装Anthropic官方SDK调用逻辑
 * - 处理Claude特定的消息格式和system指令
 * - 提供Claude模型静态列表
 * - 支持真正的SSE流式响应
 * - 支持工具调用
 * - 保留原始错误堆栈
 */
export class AnthropicAdapter extends AbstractTextProviderAdapter {
  // ===== Provider元数据 =====

  /**
   * 获取Provider元数据
   */
  public getProvider(): TextProvider {
    return {
      id: 'anthropic',
      name: 'Anthropic',
      description: 'Anthropic Claude models (Official SDK)',
      requiresApiKey: true,
      defaultBaseURL: 'https://api.anthropic.com',
      supportsDynamicModels: true,
      apiKeyUrl: 'https://console.anthropic.com/settings/keys',
      connectionSchema: {
        required: ['apiKey'],
        optional: ['baseURL'],
        fieldTypes: {
          apiKey: 'string',
          baseURL: 'string',
        }
      }
    }
  }

  /**
   * 获取静态模型列表（Claude系列）
   * 从service.ts的fetchAnthropicModelsInfo迁移 (L1115-1120)
   */
  public getModels(): TextModel[] {
    const providerId = 'anthropic'

    return [
      {
        id: 'claude-sonnet-5-5',
        name: 'Claude Sonnet 5.5',
        description: 'Balanced Claude model for everyday coding, agents, and general-purpose work',
        providerId,
        capabilities: {
          supportsTools: true,
          supportsReasoning: true,
          maxContextLength: 1000000
        },
        parameterDefinitions: this.getParameterDefinitions('claude-sonnet-5-5'),
        defaultParameterValues: this.getDefaultParameterValues('claude-sonnet-5-5')
      },
      {
        id: 'claude-opus-5-5',
        name: 'Claude Opus 5.5',
        description: 'Capable Claude model for complex reasoning and agentic tasks',
        providerId,
        capabilities: {
          supportsTools: true,
          supportsReasoning: true,
          maxContextLength: 1000000
        },
        parameterDefinitions: this.getParameterDefinitions('claude-opus-5-5'),
        defaultParameterValues: this.getDefaultParameterValues('claude-opus-5-5')
      },
      {
        id: 'claude-haiku-5-5',
        name: 'Claude Haiku 5.5',
        description: 'Fast, efficient Claude model for high-throughput workloads',
        providerId,
        capabilities: {
          supportsTools: true,
          supportsReasoning: true,
          maxContextLength: 1000000
        },
        parameterDefinitions: this.getParameterDefinitions('claude-haiku-5-5'),
        defaultParameterValues: this.getDefaultParameterValues('claude-haiku-5-5')
      }
    ]
  }

  /**
   * 动态获取模型列表
   * @param config 连接配置
   * @returns 动态获取的模型列表
   */
  public async getModelsAsync(config: TextModelConfig): Promise<TextModel[]> {
    const client = this.createClient(config)

    try {
      const response = await client.models.list()

      // 检查返回格式
      if (response && response.data && Array.isArray(response.data)) {
        const models = response.data
          .map((model: any) => {
            // 使用 buildDefaultModel 为每个模型 ID 创建 TextModel 对象
            // Anthropic API 返回的 model 对象包含: id, name, version, capabilities
            return this.buildDefaultModel(model.id)
          })
          .sort((a, b) => a.id.localeCompare(b.id))

        if (models.length === 0) {
          throw new APIError('API returned empty model list')
        }

        console.log(`[AnthropicAdapter] Successfully fetched ${models.length} models`)
        return models
      }

      throw new APIError('Unexpected API response format')
    } catch (error: any) {
      console.error('[AnthropicAdapter] Failed to fetch models:', error)

      // 连接错误处理（包括跨域检测）
      if (error.message && (error.message.includes('Failed to fetch') ||
          error.message.includes('NetworkError') ||
          error.message.includes('ECONNREFUSED') ||
          error.message.includes('CORS'))) {
        throw new APIError(`Network error: ${error.message}`)
      }

      // API 错误处理
      if (error.status) {
        throw new APIError(`Anthropic API error (${error.status}): ${error.message}`)
      }

      // 其他错误
      throw error
    }
  }

  // ===== 参数定义（用于buildDefaultModel） =====

  /**
   * 获取参数定义
   */
  protected getParameterDefinitions(modelId: string): readonly ParameterDefinition[] {
    const samplingDefinitions: ParameterDefinition[] = [
      {
        name: 'temperature',
        labelKey: 'params.temperature.label',
        descriptionKey: 'params.temperature.description',
        description: 'Sampling temperature (0-1)',
        type: 'number',
        defaultValue: 1,
        default: 1,
        minValue: 0,
        maxValue: 1,
        min: 0,
        max: 1,
        step: 0.1
      },
      {
        name: 'top_p',
        labelKey: 'params.top_p.label',
        descriptionKey: 'params.top_p.description',
        description: 'Nucleus sampling parameter',
        type: 'number',
        defaultValue: 1,
        default: 1,
        minValue: 0,
        maxValue: 1,
        min: 0,
        max: 1,
        step: 0.01
      },
      {
        name: 'top_k',
        labelKey: 'params.top_k.label',
        descriptionKey: 'params.top_k.description',
        description: 'Top-k sampling parameter',
        type: 'integer' as const,
        minValue: 1,
        min: 1,
        step: 1
      },
    ]
    const sharedDefinitions: ParameterDefinition[] = [
      {
        name: 'max_tokens',
        labelKey: 'params.max_tokens.label',
        descriptionKey: 'params.max_tokens.description',
        description: 'Maximum tokens to generate',
        type: 'integer',
        defaultValue: DEFAULT_MAX_TOKENS,
        default: DEFAULT_MAX_TOKENS,
        minValue: 1,
        min: 1,
        unitKey: 'params.tokens.unit',
        step: 1
      },
      ...(this.isAdaptiveThinkingModel(modelId) ? [{
        name: 'effort',
        labelKey: 'params.reasoning_effort.label',
        descriptionKey: 'params.reasoning_effort.description',
        description: 'Adaptive reasoning effort for Claude models with adaptive thinking.',
        type: 'string' as const,
        defaultValue: 'high',
        default: 'high',
        allowedValues: ['low', 'medium', 'high', 'xhigh', 'max']
      }] : [{
        name: 'thinking_budget_tokens',
        labelKey: 'params.thinkingBudget.label',
        descriptionKey: 'params.thinkingBudget.description',
        description: 'Extended thinking budget in tokens (requires ≥1024)',
        type: 'integer' as const,
        minValue: 1024,
        min: 1024,
        unitKey: 'params.tokens.unit',
        step: 1,
        tags: ['advanced']
      }])
    ]

    return this.isAdaptiveThinkingModel(modelId)
      ? sharedDefinitions
      : [...samplingDefinitions, ...sharedDefinitions]
  }

  /**
   * 获取默认参数值
   * 返回空对象,让服务器使用官方默认值,避免客户端错误默认值影响效果
   */
  protected getDefaultParameterValues(modelId: string): Record<string, unknown> {
    return {
      max_tokens: DEFAULT_MAX_TOKENS, // 8192 - Anthropic API 强制要求
      ...(this.isAdaptiveThinkingModel(modelId) ? { effort: 'high' } : {})
    }
  }

  /**
   * 仅支持 adaptive thinking + effort 的模型：拒绝 budget_tokens 与采样参数（temperature/top_p/top_k）
   * Claude 5 全系（Opus/Sonnet/Haiku/Fable/Mythos）以及 Opus 4.7/4.8
   */
  private isAdaptiveThinkingModel(modelId: string): boolean {
    return /^claude-(?:(?:opus|sonnet|haiku|fable|mythos)-5|opus-4-[78])(?:-|$)/.test(modelId)
  }

  private applyThinkingConfig(
    requestParams: Record<string, any>,
    modelId: string,
    thinkingBudgetTokens: unknown,
    effort: unknown
  ): void {
    if (this.isAdaptiveThinkingModel(modelId)) {
      requestParams.thinking = { type: 'adaptive' }
      if (['low', 'medium', 'high', 'xhigh', 'max'].includes(String(effort))) {
        requestParams.output_config = {
          ...(requestParams.output_config || {}),
          effort
        }
      }
      return
    }

    if (typeof thinkingBudgetTokens === 'number' && thinkingBudgetTokens >= 1024) {
      requestParams.thinking = {
        type: 'enabled',
        budget_tokens: thinkingBudgetTokens
      }
    }
  }

  // ===== 核心方法实现 =====

  /**
   * 发送消息（使用官方 SDK）
   */
  protected async doSendMessage(
    messages: Message[],
    config: TextModelConfig
  ): Promise<LLMResponse> {
    const client = this.createClient(config)

    try {
      // 提取已知参数和自定义参数
      const {
        max_tokens,
        temperature,
        top_p,
        top_k,
        thinking_budget_tokens,
        effort,
        ...otherParams // 其他参数（包括自定义参数）
      } = (config.paramOverrides || {}) as any

      const requestParams: any = {
        model: config.modelMeta.id,
        messages: this.convertMessages(messages),
        max_tokens: max_tokens ?? DEFAULT_MAX_TOKENS // 强制预设值，Anthropic API 必需
      }

      // 只在用户明确设置时才添加参数，避免使用客户端默认值
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && temperature !== undefined) {
        requestParams.temperature = temperature
      }
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && top_p !== undefined) {
        requestParams.top_p = top_p
      }
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && top_k !== undefined) {
        requestParams.top_k = top_k
      }

      // 添加系统消息（如果有）
      const systemMessage = this.extractSystemMessage(messages)
      if (systemMessage) {
        requestParams.system = systemMessage
      }

      // 添加其他参数（包括自定义参数）
      Object.assign(requestParams, otherParams)
      this.applyThinkingConfig(requestParams, config.modelMeta.id, thinking_budget_tokens, effort)

      const response = await client.messages.create(requestParams)

      // 提取 thinking 内容
      const reasoning = this.extractThinking(response)

      return {
        content: this.extractContent(response),
        reasoning,
        metadata: this.buildResponseMetadata(response)
      }
    } catch (error) {
      throw this.handleError(error)
    }
  }

  protected async doSendImageUnderstanding(
    request: ImageUnderstandingRequest,
    config: TextModelConfig
  ): Promise<LLMResponse> {
    const content = [
      { type: 'text', text: request.userPrompt },
      ...request.images.map(image => ({
        type: 'image',
        source: { type: 'base64', media_type: image.mimeType || 'image/png', data: image.b64 }
      }))
    ]
    return this.sendMediaMessage(content, config, request.systemPrompt, request.paramOverrides)
  }

  async sendVideoUnderstanding({ prompt, video }: VideoUnderstandingRequest, config: TextModelConfig): Promise<LLMResponse> {
    const source = video.kind === 'url'
      ? { type: 'url', url: video.url }
      : { type: 'base64', media_type: video.mimeType, data: video.data }
    return this.sendMediaMessage([{ type: 'document', source }, { type: 'text', text: prompt }], config, undefined, undefined, { maxRetries: 0 })
  }

  private async sendMediaMessage(
    content: unknown[], config: TextModelConfig, systemPrompt?: string,
    paramOverrides?: Record<string, unknown>, options?: { maxRetries: number }
  ): Promise<LLMResponse> {
    const client = this.createClient(config)

    try {
      const mergedParams = {
        ...(config.paramOverrides || {}),
        ...(paramOverrides || {})
      } as Record<string, unknown>

      const {
        max_tokens,
        temperature,
        top_p,
        top_k,
        thinking_budget_tokens,
        effort,
        responseMimeType: _responseMimeType,
        ...otherParams
      } = mergedParams as any

      const requestParams: any = {
        model: config.modelMeta.id,
        messages: [{ role: 'user', content }],
        max_tokens: max_tokens ?? DEFAULT_MAX_TOKENS
      }

      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && temperature !== undefined) {
        requestParams.temperature = temperature
      }
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && top_p !== undefined) {
        requestParams.top_p = top_p
      }
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && top_k !== undefined) {
        requestParams.top_k = top_k
      }
      if (systemPrompt?.trim()) {
        requestParams.system = systemPrompt
      }
      Object.assign(requestParams, otherParams)
      this.applyThinkingConfig(requestParams, config.modelMeta.id, thinking_budget_tokens, effort)

      const response = await client.messages.create(requestParams, options)
      const reasoning = this.extractThinking(response)

      return {
        content: this.extractContent(response),
        reasoning,
        metadata: this.buildResponseMetadata(response)
      }
    } catch (error) {
      throw this.handleError(error)
    }
  }

  protected async doSendImageUnderstandingStream(
    request: ImageUnderstandingRequest,
    config: TextModelConfig,
    callbacks: StreamHandlers
  ): Promise<void> {
    const client = this.createClient(config)
    const thinkState = { isInThinkMode: false, buffer: '' }

    try {
      const mergedParams = {
        ...(config.paramOverrides || {}),
        ...(request.paramOverrides || {})
      } as Record<string, unknown>

      const {
        max_tokens,
        temperature,
        top_p,
        top_k,
        thinking_budget_tokens,
        effort,
        responseMimeType: _responseMimeType,
        ...otherParams
      } = mergedParams as any

      const requestParams: any = {
        model: config.modelMeta.id,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: request.userPrompt
              },
              ...request.images.map((image) => ({
                type: 'image',
                source: {
                  type: 'base64',
                  media_type: image.mimeType || 'image/png',
                  data: image.b64
                }
              }))
            ]
          }
        ],
        max_tokens: max_tokens ?? DEFAULT_MAX_TOKENS
      }

      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && temperature !== undefined) {
        requestParams.temperature = temperature
      }
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && top_p !== undefined) {
        requestParams.top_p = top_p
      }
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && top_k !== undefined) {
        requestParams.top_k = top_k
      }
      if (request.systemPrompt?.trim()) {
        requestParams.system = request.systemPrompt
      }
      Object.assign(requestParams, otherParams)
      this.applyThinkingConfig(requestParams, config.modelMeta.id, thinking_budget_tokens, effort)

      const stream = callbacks.signal
        ? await client.messages.stream(requestParams, { signal: callbacks.signal })
        : await client.messages.stream(requestParams)

      let accumulatedReasoning = ''

      ;(stream as any).on('thinking', (thinkingDelta: string) => {
        accumulatedReasoning += thinkingDelta
        callbacks.onReasoningToken?.(thinkingDelta)
      })

      ;(stream as any).on('text', (text: string) => {
        this.processStreamContentWithThinkTags(text, callbacks, thinkState)
      })

      ;(stream as any).on('error', (error: any) => {
        callbacks.onError(error)
      })

      const message = await stream.finalMessage()
      this.flushThinkTagBuffer(callbacks, thinkState)

      await callbacks.onComplete({
        content: this.extractContent(message),
        reasoning: accumulatedReasoning || undefined,
        metadata: this.buildResponseMetadata(message)
      })

    } catch (error) {
      callbacks.onError(this.handleError(error))
      throw error
    }
  }

  /**
   * 发送流式消息（真正的 SSE 流）
   */
  protected async doSendMessageStream(
    messages: Message[],
    config: TextModelConfig,
    callbacks: StreamHandlers
  ): Promise<void> {
    const client = this.createClient(config)
    const thinkState = { isInThinkMode: false, buffer: '' }

    try {
      // 提取已知参数和自定义参数
      const {
        max_tokens,
        temperature,
        top_p,
        top_k,
        thinking_budget_tokens,
        effort,
        ...otherParams // 其他参数（包括自定义参数）
      } = (config.paramOverrides || {}) as any

      const requestParams: any = {
        model: config.modelMeta.id,
        messages: this.convertMessages(messages),
        max_tokens: max_tokens ?? DEFAULT_MAX_TOKENS // 强制预设值，Anthropic API 必需
      }

      // 只在用户明确设置时才添加参数，避免使用客户端默认值
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && temperature !== undefined) {
        requestParams.temperature = temperature
      }
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && top_p !== undefined) {
        requestParams.top_p = top_p
      }
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && top_k !== undefined) {
        requestParams.top_k = top_k
      }

      // 添加系统消息（如果有）
      const systemMessage = this.extractSystemMessage(messages)
      if (systemMessage) {
        requestParams.system = systemMessage
      }

      // 添加其他参数（包括自定义参数）
      Object.assign(requestParams, otherParams)
      this.applyThinkingConfig(requestParams, config.modelMeta.id, thinking_budget_tokens, effort)

      const stream = callbacks.signal
        ? await client.messages.stream(requestParams, { signal: callbacks.signal })
        : await client.messages.stream(requestParams)

      let accumulatedReasoning = ''

      // 监听原生 thinking 事件（Extended Thinking）
      ;(stream as any).on('thinking', (thinkingDelta: string) => {
        accumulatedReasoning += thinkingDelta
        if (callbacks.onReasoningToken) {
          callbacks.onReasoningToken(thinkingDelta)
        }
      })

      // 监听文本内容事件（同时支持 <think> 标签）
      ;(stream as any).on('text', (text: string) => {
        this.processStreamContentWithThinkTags(text, callbacks, thinkState)
      })

      // 监听最终消息
      ;(stream as any).on('error', (error: any) => {
        callbacks.onError(error)
      })

      // 等待流完成
      const message = await stream.finalMessage()
      this.flushThinkTagBuffer(callbacks, thinkState)

      const response: LLMResponse = {
        content: this.extractContent(message),
        reasoning: accumulatedReasoning || undefined,
        metadata: this.buildResponseMetadata(message)
      }
      await callbacks.onComplete(response)

    } catch (error) {
      callbacks.onError(this.handleError(error))
      throw error
    }
  }

  /**
   * 发送带工具调用的流式消息
   * 使用标准的 messages.stream API，手动处理工具调用
   */
  public async sendMessageStreamWithTools(
    messages: Message[],
    config: TextModelConfig,
    tools: ToolDefinition[],
    callbacks: StreamHandlers
  ): Promise<void> {
    const client = this.createClient(config)
    const thinkState = { isInThinkMode: false, buffer: '' }

    try {
      // 提取已知参数和自定义参数
      const {
        max_tokens,
        temperature,
        top_p,
        top_k,
        thinking_budget_tokens,
        effort,
        ...otherParams // 其他参数（包括自定义参数）
      } = (config.paramOverrides || {}) as any

      const requestParams: any = {
        model: config.modelMeta.id,
        messages: this.convertMessages(messages),
        tools: this.convertTools(tools),
        max_tokens: max_tokens ?? DEFAULT_MAX_TOKENS // 强制预设值，Anthropic API 必需
      }

      // 只在用户明确设置时才添加参数，避免使用客户端默认值
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && temperature !== undefined) {
        requestParams.temperature = temperature
      }
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && top_p !== undefined) {
        requestParams.top_p = top_p
      }
      if (!this.isAdaptiveThinkingModel(config.modelMeta.id) && top_k !== undefined) {
        requestParams.top_k = top_k
      }

      // 添加系统消息（如果有）
      const systemMessage = this.extractSystemMessage(messages)
      if (systemMessage) {
        requestParams.system = systemMessage
      }

      // 添加其他参数（包括自定义参数）
      Object.assign(requestParams, otherParams)
      this.applyThinkingConfig(requestParams, config.modelMeta.id, thinking_budget_tokens, effort)

      const stream = callbacks.signal
        ? await client.messages.stream(requestParams, { signal: callbacks.signal })
        : await client.messages.stream(requestParams)

      const toolCalls: ToolCall[] = []
      let accumulatedReasoning = ''
      stream.on('thinking', delta => {
        accumulatedReasoning += delta
        callbacks.onReasoningToken?.(delta)
      })
      stream.on('text', text => {
        this.processStreamContentWithThinkTags(text, callbacks, thinkState)
      })
      // The SDK emits contentBlock once it has assembled the full input, including empty objects.
      stream.on('contentBlock', block => {
        if (block.type !== 'tool_use') return
        const call: ToolCall = {
          id: block.id,
          type: 'function',
          function: { name: block.name, arguments: JSON.stringify(block.input) }
        }
        toolCalls.push(call)
        callbacks.onToolCall?.(call)
      })


      const message = await stream.finalMessage()
      this.flushThinkTagBuffer(callbacks, thinkState)

      const response: LLMResponse = {
        content: this.extractContent(message),
        reasoning: accumulatedReasoning || undefined,
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
        metadata: this.buildResponseMetadata(message)
      }
      await callbacks.onComplete(response)

    } catch (error) {
      callbacks.onError(this.handleError(error))
      throw error
    }
  }

  // ===== 内部辅助方法 =====

  /**
   * 创建配置好的客户端实例
   */
  private createClient(config: TextModelConfig): Anthropic {
    const options: any = {
      apiKey: config.connectionConfig?.apiKey || '',
      dangerouslyAllowBrowser: true // 根据实际环境配置
    }

    // Local Anthropic-compatible proxies can be unauthenticated. Explicitly omit
    // auth as supported by the SDK; never fabricate a gateway key in user config.
    if (!config.connectionConfig?.apiKey && isLocalServiceAddress(config.connectionConfig?.baseURL)) {
      options.defaultHeaders = { 'X-Api-Key': null, Authorization: null }
    }

    if (config.connectionConfig?.baseURL) {
      // 规范化 baseURL：移除末尾的 /v1 后缀（SDK 会自动添加）
      let baseURL = config.connectionConfig.baseURL
      if (baseURL.endsWith('/v1')) {
        baseURL = baseURL.slice(0, -3)
      }
      options.baseURL = baseURL
    }

    if (config.connectionConfig?.timeout) {
      options.timeout = config.connectionConfig.timeout
    }

    return new Anthropic(options)
  }

  /**
   * 转换消息格式
   */
  private convertMessages(messages: Message[]): Anthropic.MessageParam[] {
    const converted: Anthropic.MessageParam[] = []
    let results: Anthropic.ToolResultBlockParam[] | undefined
    for (const msg of messages) {
      if (msg.role === 'system') continue
      if (msg.role === 'tool') {
        if (!msg.tool_call_id) throw new RequestConfigError('Tool result requires a tool_call_id')
        // Parallel calls are answered together in the next user turn.
        if (!results) {
          results = []
          converted.push({ role: 'user', content: results })
        }
        results.push({ type: 'tool_result', tool_use_id: msg.tool_call_id, content: msg.content })
        continue
      }
      results = undefined
      if (msg.role === 'assistant' && msg.tool_calls?.length) {
        const content: Anthropic.ContentBlockParam[] = []
        if (msg.content) content.push({ type: 'text', text: msg.content })
        for (const call of msg.tool_calls) {
          let input: unknown
          try {
            input = JSON.parse(call.function.arguments)
          } catch {
            throw new RequestConfigError('Tool arguments must be valid JSON')
          }
          if (!input || typeof input !== 'object' || Array.isArray(input)) {
            throw new RequestConfigError('Tool arguments must be a JSON object')
          }
          content.push({ type: 'tool_use', id: call.id, name: call.function.name, input })
        }
        converted.push({ role: 'assistant', content })
      } else {
        converted.push({ role: msg.role, content: msg.content })
      }
    }
    return converted
  }

  /**
   * 提取系统消息
   */
  private extractSystemMessage(messages: Message[]): string | undefined {
    const systemMessages = messages.filter(msg => msg.role === 'system')
    return systemMessages.length > 0
      ? systemMessages.map(msg => msg.content).join('\n')
      : undefined
  }

  private buildResponseMetadata(message: Anthropic.Message): NonNullable<LLMResponse['metadata']> {
    const usage = normalizeAnthropicUsage(message?.usage)
    const tokens = usage?.totalTokens
      ?? (usage && (usage.inputTokens !== null || usage.outputTokens !== null)
        ? (usage.inputTokens ?? 0) + (usage.outputTokens ?? 0)
        : undefined)

    return {
      model: message.model,
      finishReason: message.stop_reason || undefined,
      tokens,
      ...(usage ? { usage } : {})
    }
  }

  /**
   * 提取响应内容
   */
  private extractContent(response: any): string {
    if (!response.content || response.content.length === 0) {
      return ''
    }

    return response.content
      .filter((block: any) => block.type === 'text')
      .map((block: any) => block.text)
      .join('')
  }

  /**
   * 转换工具定义
   */
  private convertTools(tools: ToolDefinition[]) {
    return tools.map(tool => ({
      name: tool.function.name,
      description: tool.function.description || '',
      input_schema: {
        type: 'object' as const,
        properties: (tool.function.parameters as any)?.properties || {},
        required: (tool.function.parameters as any)?.required || []
      }
    }))
  }

  /**
   * 提取 thinking 内容（Extended Thinking）
   */
  private extractThinking(response: any): string | undefined {
    if (!response.content || response.content.length === 0) {
      return undefined
    }

    const thinkingBlocks = response.content.filter(
      (block: any) => block.type === 'thinking'
    )

    if (thinkingBlocks.length === 0) {
      return undefined
    }

    return thinkingBlocks
      .map((block: any) => block.thinking)
      .join('\n')
  }

  /**
   * 错误处理
   */
  private handleError(error: any): Error {
    if (error.status) {
      return new Error(`Anthropic API error (${error.status}): ${error.message}`)
    }
    return error instanceof Error ? error : new Error(String(error))
  }
}
