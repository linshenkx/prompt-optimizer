import OpenAI from 'openai'
import { AbstractTextProviderAdapter } from './abstract-adapter'
import { APIError } from '../errors'
import { toModelMessage } from '../messages'
import { normalizeChatCompletionUsage, normalizeResponsesUsage } from '../usage'
import { normalizeCustomRequestHeaders } from '../../../utils/custom-request-headers'
import type {
  TextProvider,
  TextModel,
  TextModelConfig,
  Message,
  ImageUnderstandingRequest,
  VideoUnderstandingRequest,
  LLMResponse,
  LLMTokenUsage,
  StreamHandlers,
  ToolCall,
  ToolDefinition,
  ParameterDefinition
} from '../types'

// Keep Gemini's opaque replay metadata out of Chat Completions requests.
function toChatMessage(message: Message): Message {
  const result = toModelMessage(message)
  if (!result.tool_calls?.some(call => call.geminiThoughtSignature !== undefined)) return result
  return {
    ...result,
    tool_calls: result.tool_calls.map(({ geminiThoughtSignature: _signature, ...call }) => call)
  }
}

function createToolCallEmitter(callbacks: StreamHandlers) {
  const emitted = new Set<ToolCall>()
  return (call: ToolCall, delta?: string) => {
    if (!callbacks.onToolCall || emitted.has(call) || !call.id || !call.function.name) return

    // Only a closing brace can complete object arguments. Check the new
    // fragment, not the growing buffer. At stream end also accept other JSON.
    if (delta !== undefined && !delta.trimEnd().endsWith('}')) return
    try {
      JSON.parse(call.function.arguments)
    } catch {
      return
    }
    emitted.add(call)
    callbacks.onToolCall(call)
  }
}

interface ModelOverride {
  id: string
  name: string
  description: string
  capabilities?: Partial<TextModel['capabilities']>
  defaultParameterValues?: Record<string, unknown>
}

/**
 * OpenAI 静态模型定义
 */
const OPENAI_STATIC_MODELS: ModelOverride[] = [
  {
    id: 'gpt-5.6-terra',
    name: 'GPT-5.6 Terra',
    description: 'Balanced GPT-5.6 model for general-purpose work with strong reasoning and low latency',
    capabilities: {
      supportsTools: true,
      supportsReasoning: true,
      maxContextLength: 1050000
    },
    defaultParameterValues: {
      reasoning_effort: 'none'
    }
  },
  {
    id: 'gpt-6-astra',
    name: 'GPT-6 Astra',
    description: 'Most capable OpenAI model for the hardest end-to-end work',
    capabilities: {
      supportsTools: true,
      supportsReasoning: true,
      maxContextLength: 1050000
    },
    defaultParameterValues: {
      reasoning_effort: 'low'
    }
  },
  {
    id: 'gpt-5.6-luna',
    name: 'GPT-5.6 Luna',
    description: 'Fast GPT-5.6 model for cost-sensitive, high-throughput workloads',
    capabilities: {
      supportsTools: true,
      supportsReasoning: true,
      maxContextLength: 1050000
    },
    defaultParameterValues: {
      reasoning_effort: 'none'
    }
  }
]

type OpenAIRequestStyle = 'chat_completions' | 'responses'

/**
 * OpenAI SDK适配器实现
 * 同时支持OpenAI官方API和OpenAI兼容API（DeepSeek, Zhipu等）
 *
 * 职责：
 * - 封装OpenAI SDK调用逻辑
 * - 处理baseURL规范化（移除'/chat/completions'后缀）
 * - 支持浏览器环境（dangerouslyAllowBrowser）
 * - 支持动态模型获取（models.list() API）
 * - 保留SDK原始错误堆栈
 */
export class OpenAIAdapter extends AbstractTextProviderAdapter {
  // ===== Provider元数据 =====

  /**
   * 获取Provider元数据
   */
  public getProvider(): TextProvider {
    return {
      id: 'openai',
      name: 'OpenAI',
      description: 'Official OpenAI API',
      requiresApiKey: true,
      defaultBaseURL: 'https://api.openai.com/v1',
      supportsDynamicModels: true,
      apiKeyUrl: 'https://platform.openai.com/api-keys',
      connectionSchema: {
        required: ['apiKey'],
        optional: ['baseURL', 'requestStyle'],
        fieldTypes: {
          apiKey: 'string',
          baseURL: 'string',
          requestStyle: 'string'
        }
      }
    }
  }

  /**
   * 获取静态模型列表（OpenAI官方模型）
   */
  public getModels(): TextModel[] {
    return OPENAI_STATIC_MODELS.map((definition) => {
      const baseModel = this.buildDefaultModel(definition.id)

      return {
        ...baseModel,
        name: definition.name,
        description: definition.description,
        capabilities: {
          ...baseModel.capabilities,
          ...(definition.capabilities ?? {})
        },
        defaultParameterValues: definition.defaultParameterValues
          ? {
              ...(baseModel.defaultParameterValues ?? {}),
              ...definition.defaultParameterValues
            }
          : baseModel.defaultParameterValues
      }
    })
  }

  /**
   * 动态获取模型列表（调用OpenAI models.list() API）
   * @param config 连接配置
   * @returns 动态获取的模型列表
   */
  public async getModelsAsync(config: TextModelConfig): Promise<TextModel[]> {
    // 验证baseURL以/v1结尾
    const baseURL = config.connectionConfig.baseURL || this.getProvider().defaultBaseURL

    const openai = this.createOpenAIInstance(config, false)

    try {
      const response = await openai.models.list()

      // 检查返回格式
      if (response && response.data && Array.isArray(response.data)) {
        const models = response.data
          .map((model) => {
            // 使用buildDefaultModel为每个模型ID创建TextModel对象
            return this.buildDefaultModel(model.id)
          })
          .sort((a, b) => a.id.localeCompare(b.id))

        if (models.length === 0) {
          throw new APIError('API returned empty model list')
        }

        return models
      }

      throw new APIError('Unexpected API response format')
    } catch (error: any) {
      console.error('[OpenAIAdapter] Failed to fetch models:', error)

      // 连接错误处理（包括跨域检测）
      if (error.message && (error.message.includes('Failed to fetch') ||
          error.message.includes('Connection error'))) {
        const isCrossOriginError = this.detectCrossOriginError(error, baseURL)

        if (isCrossOriginError) {
          throw new APIError(`Cross-origin connection failed: ${error.message}`)
        } else {
          throw new APIError(`Connection failed: ${error.message}`)
        }
      }

      // API返回的错误信息
      if (error.response?.data) {
        throw new APIError(`API error: ${JSON.stringify(error.response.data)}`)
      }

      // 其他错误,保持原始信息
      throw new APIError(error.message || 'Unknown error')
    }
  }

  // ===== 参数定义（用于buildDefaultModel） =====

  /**
   * 获取参数定义
   * 基于 OpenAI 官方文档: https://platform.openai.com/docs/api-reference/chat/create
   */
  protected getParameterDefinitions(modelId: string): readonly ParameterDefinition[] {
    const isAstra = modelId === 'gpt-6-astra'
    return [
      {
        name: 'reasoning_effort',
        labelKey: 'params.reasoning_effort.label',
        descriptionKey: 'params.reasoning_effort.description',
        description: 'Reasoning effort for current OpenAI models.',
        type: 'string',
        defaultValue: isAstra ? 'low' : 'none',
        default: isAstra ? 'low' : 'none',
        allowedValues: isAstra
          ? ['low', 'medium', 'high', 'xhigh', 'max']
          : ['none', 'low', 'medium', 'high', 'xhigh', 'max']
      },
      {
        name: 'temperature',
        labelKey: 'params.temperature.label',
        descriptionKey: 'params.temperature.description',
        description: 'Sampling temperature (0-2). Higher values make output more random.',
        type: 'number',
        defaultValue: 1,
        default: 1,
        minValue: 0,
        maxValue: 2,
        min: 0,
        max: 2,
        step: 0.1
      },
      {
        name: 'top_p',
        labelKey: 'params.top_p.label',
        descriptionKey: 'params.top_p.description',
        description: 'Nucleus sampling parameter (0-1). Alternative to temperature.',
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
        name: 'max_completion_tokens',
        labelKey: 'params.max_completion_tokens.label',
        descriptionKey: 'params.max_completion_tokens.description',
        description: 'Maximum tokens in completion (recommended over max_tokens)',
        type: 'integer',
        minValue: 1,
        maxValue: 1000000,
        min: 1,
        max: 1000000,
        step: 1,
        unitKey: 'params.tokens.unit'
      },
      {
        name: 'max_tokens',
        labelKey: 'params.max_tokens.label',
        descriptionKey: 'params.max_tokens.description',
        description: 'Deprecated: Use max_completion_tokens instead',
        type: 'integer',
        minValue: 1,
        maxValue: 1000000,
        min: 1,
        max: 1000000,
        step: 1,
        unitKey: 'params.tokens.unit'
      },
      {
        name: 'presence_penalty',
        labelKey: 'params.presence_penalty.label',
        descriptionKey: 'params.presence_penalty.description',
        description: 'Presence penalty (-2.0 to 2.0). Penalizes tokens based on presence.',
        type: 'number',
        defaultValue: 0,
        default: 0,
        minValue: -2,
        maxValue: 2,
        min: -2,
        max: 2,
        step: 0.1
      },
      {
        name: 'frequency_penalty',
        labelKey: 'params.frequency_penalty.label',
        descriptionKey: 'params.frequency_penalty.description',
        description: 'Frequency penalty (-2.0 to 2.0). Penalizes tokens based on frequency.',
        type: 'number',
        defaultValue: 0,
        default: 0,
        minValue: -2,
        maxValue: 2,
        min: -2,
        max: 2,
        step: 0.1
      },
      {
        name: 'logprobs',
        labelKey: 'params.logprobs.label',
        descriptionKey: 'params.logprobs.description',
        description: 'Return log probabilities of output tokens',
        type: 'boolean',
        defaultValue: false,
        default: false
      },
      {
        name: 'top_logprobs',
        labelKey: 'params.top_logprobs.label',
        descriptionKey: 'params.top_logprobs.description',
        description: 'Number of most likely tokens to return (0-20)',
        type: 'integer',
        minValue: 0,
        maxValue: 20,
        min: 0,
        max: 20,
        step: 1
      },
      {
        name: 'seed',
        labelKey: 'params.seed.label',
        descriptionKey: 'params.seed.description',
        description: 'Seed for deterministic sampling (integer)',
        type: 'integer',
        minValue: 0,
        maxValue: 2147483647,
        min: 0,
        max: 2147483647,
        step: 1
      },
      {
        name: 'n',
        labelKey: 'params.n.label',
        descriptionKey: 'params.n.description',
        description: 'Number of completions to generate (default: 1)',
        type: 'integer',
        defaultValue: 1,
        default: 1,
        minValue: 1,
        maxValue: 10,
        min: 1,
        max: 10,
        step: 1
      },
      {
        name: 'timeout',
        labelKey: 'params.timeout.label',
        descriptionKey: 'params.timeout.description_openai',
        description: 'Client timeout in milliseconds (OpenAI SDK setting)',
        type: 'integer',
        defaultValue: 60000,
        default: 60000,
        minValue: 1000,
        maxValue: 600000,
        min: 1000,
        max: 600000,
        step: 1000,
        unit: 'ms'
      }
    ]
  }

  /**
   * 获取默认参数值
   * 返回空对象,让服务器使用官方默认值,避免客户端错误默认值影响效果
   */
  protected getDefaultParameterValues(_modelId: string): Record<string, unknown> {
    return {}
  }

  protected getRequestStyle(config: TextModelConfig): OpenAIRequestStyle {
    const rawRequestStyle = String(config.connectionConfig.requestStyle || '').trim().toLowerCase()
    return rawRequestStyle === 'responses' ? 'responses' : 'chat_completions'
  }

  private shouldIncludeStreamUsage(
    config: TextModelConfig,
    restParams: Record<string, unknown>
  ): boolean {
    if (restParams.stream_options !== undefined) {
      return false
    }

    const providerId = config.providerMeta?.id || this.getProvider().id
    if (this.getProvider().id !== 'openai' || providerId !== 'openai') {
      return false
    }

    const rawBaseURL = (config.connectionConfig?.baseURL || this.getProvider().defaultBaseURL || '').trim()
    if (!rawBaseURL) {
      return true
    }

    try {
      return new URL(rawBaseURL).hostname.toLowerCase() === 'api.openai.com'
    } catch {
      return false
    }
  }

  private buildChatStreamRequest(messages: Message[], config: TextModelConfig) {
    const { timeout: _timeout, model: _model, messages: _messages, stream: _stream, ...parameters } = config.paramOverrides ?? {}
    return {
      model: config.modelMeta.id,
      messages: messages.map(toChatMessage),
      stream: true as const,
      ...(this.shouldIncludeStreamUsage(config, parameters)
        ? { stream_options: { include_usage: true } }
        : {}),
      ...parameters
    }
  }

  private buildResponsesInput(messages: Message[]): OpenAI.Responses.ResponseInput {
    const input: OpenAI.Responses.ResponseInput = []
    for (const [index, message] of messages.entries()) {
      if (message.role === 'tool') {
        input.push({
          type: 'function_call_output',
          call_id: message.tool_call_id || message.name || `tool_call_${index}`,
          output: message.content
        })
        continue
      }

      if (message.content) input.push({ role: message.role, content: message.content })
      if (message.role === 'assistant') {
        for (const call of message.tool_calls ?? []) {
          input.push({
            type: 'function_call',
            call_id: call.id,
            name: call.function.name,
            arguments: call.function.arguments
          })
        }
      }
    }
    return input
  }

  private buildImageDataUrl(image: ImageUnderstandingRequest['images'][number]): string {
    const imageData = image.b64.trim()
    if (/^data:/i.test(imageData)) {
      return imageData
    }

    return `data:${image.mimeType || 'image/png'};base64,${imageData}`
  }

  protected buildResponsesImageUnderstandingInput(
    request: ImageUnderstandingRequest
  ): any[] {
    const input: any[] = []

    if (request.systemPrompt?.trim()) {
      input.push({
        role: 'system',
        content: [
          {
            type: 'input_text',
            text: request.systemPrompt
          }
        ]
      })
    }

    input.push({
      role: 'user',
      content: [
        {
          type: 'input_text',
          text: request.userPrompt
        },
        ...request.images.map((image) => ({
          type: 'input_image',
          image_url: this.buildImageDataUrl(image)
        }))
      ]
    })

    return input
  }

  private normalizeResponsesParams(paramOverrides: Record<string, unknown> | undefined): Record<string, unknown> {
    const {
      timeout: _timeout,
      model: _paramModel,
      messages: _paramMessages,
      input: _paramInput,
      stream: _paramStream,
      max_tokens,
      max_completion_tokens,
      presence_penalty: _presencePenalty,
      frequency_penalty: _frequencyPenalty,
      n: _n,
      seed: _seed,
      logprobs,
      reasoning_effort,
      responseMimeType: _responseMimeType,
      ...restParams
    } = (paramOverrides || {}) as Record<string, unknown>

    const normalizedParams: Record<string, unknown> = { ...restParams }
    const normalizedMaxOutputTokens =
      max_completion_tokens ?? max_tokens ?? normalizedParams.max_output_tokens

    if (normalizedMaxOutputTokens !== undefined) {
      normalizedParams.max_output_tokens = normalizedMaxOutputTokens
    }

    if (logprobs === true && normalizedParams.include === undefined) {
      normalizedParams.include = ['message.output_text.logprobs']
    }

    if (reasoning_effort !== undefined) {
      const existingReasoning = normalizedParams.reasoning
      normalizedParams.reasoning = {
        ...(existingReasoning && typeof existingReasoning === 'object' ? existingReasoning : {}),
        effort: reasoning_effort
      }
    }

    return normalizedParams
  }

  private async sendResponsesMessage(
    openai: OpenAI,
    messages: Message[],
    config: TextModelConfig,
    inputOverride?: any[],
    paramOverrides?: Record<string, unknown>
  ): Promise<LLMResponse> {
    const responsesConfig: any = {
      model: config.modelMeta.id,
      input: inputOverride ?? this.buildResponsesInput(messages),
      ...this.normalizeResponsesParams(paramOverrides ?? config.paramOverrides)
    }

    const response: any = await openai.responses.create(responsesConfig)
    return this.parseResponsesResponse(response, config.modelMeta.id)
  }

  private buildResponsesStreamRequest(
    messages: Message[],
    config: TextModelConfig,
    inputOverride?: any[],
    paramOverrides?: Record<string, unknown>
  ) {
    return {
      model: config.modelMeta.id,
      input: inputOverride ?? this.buildResponsesInput(messages),
      stream: true as const,
      ...this.normalizeResponsesParams(paramOverrides ?? config.paramOverrides)
    }
  }

  private async sendResponsesMessageStream(
    openai: OpenAI,
    messages: Message[],
    config: TextModelConfig,
    callbacks: StreamHandlers,
    tools?: ToolDefinition[],
    inputOverride?: any[],
    paramOverrides?: Record<string, unknown>
  ): Promise<void> {
    const responsesConfig = {
      ...this.buildResponsesStreamRequest(messages, config, inputOverride, paramOverrides),
      ...(tools?.length ? { tools: tools.map(tool => ({ type: 'function', ...tool.function })) } : {})
    } as unknown as OpenAI.Responses.ResponseCreateParamsStreaming & { model: string }

    const stream = callbacks.signal
        ? await openai.responses.create(responsesConfig, { signal: callbacks.signal })
        : await openai.responses.create(responsesConfig)
    await this.consumeResponsesStream(stream, config.modelMeta.id, callbacks)
  }

  protected async consumeResponsesStream(
    stream: AsyncIterable<any>, modelId: string, callbacks: StreamHandlers, requireCompleted = false
  ): Promise<void> {
    let completed = false
    let accumulatedContent = ''
    let accumulatedReasoning = ''
    let usage: LLMTokenUsage | undefined
    const thinkState = { isInThinkMode: false, buffer: '' }
    const toolCalls = new Map<number, ToolCall>()
    const emitToolCall = createToolCallEmitter(callbacks)

    for await (const event of stream) {
      if (
        event &&
        typeof event === 'object' &&
        !('type' in event) &&
        typeof event.message === 'string'
      ) {
        if (requireCompleted) throw Object.assign(new Error('Response failed'), { code: event.code })
        const providerErrorMessage = typeof event.code === 'string'
          ? `${event.code}: ${event.message}`
          : event.message
        throw new APIError(providerErrorMessage)
      }

      switch (event.type) {
        case 'response.output_text.delta': {
          const delta = event.delta || ''
          if (delta) {
            accumulatedContent += delta
            this.processStreamContentWithThinkTags(delta, callbacks, thinkState)
          }
          break
        }
        case 'response.reasoning_text.delta':
        case 'response.reasoning_summary_text.delta': {
          const delta = event.delta || ''
          if (delta) {
            accumulatedReasoning += delta
            callbacks.onReasoningToken?.(delta)
          }
          break
        }
        case 'response.output_item.added': {
          const item = event.item
          if (item?.type === 'function_call') {
            toolCalls.set(event.output_index, {
              id: item.call_id || item.id || '',
              type: 'function',
              function: {
                name: item.name || '',
                arguments: item.arguments || ''
              }
            })
          }
          break
        }
        case 'response.function_call_arguments.delta': {
          const currentToolCall: ToolCall = toolCalls.get(event.output_index) || {
            id: event.item_id || '',
            type: 'function',
            function: {
              name: '',
              arguments: ''
            }
          }

          currentToolCall.function.arguments += event.delta || ''
          toolCalls.set(event.output_index, currentToolCall)
          emitToolCall(currentToolCall, event.delta || '')
          break
        }
        case 'response.completed': {
          completed = true
          const completedResponse = event.response
          usage = normalizeResponsesUsage(completedResponse?.usage) ?? usage
          if (!accumulatedContent) {
            accumulatedContent = completedResponse?.output_text || this.extractResponsesText(completedResponse?.output)
          }
          if (!accumulatedReasoning) {
            accumulatedReasoning = this.extractResponsesReasoning(completedResponse?.output)
          }
          break
        }
        case 'response.failed': {
          if (requireCompleted) throw Object.assign(new Error('Response failed'), { code: event.response?.error?.code })
          throw new APIError('Responses API request failed')
        }
        case 'response.incomplete':
          if (requireCompleted) throw new Error('chatgptSubscription.incomplete')
          break
        case 'error': {
          const errorCode = event.code || event.error?.code
          if (requireCompleted) throw Object.assign(new Error('Response failed'), { code: errorCode })
          const errorMessage = event.message || event.error?.message
          const providerErrorMessage =
            typeof errorCode === 'string' && typeof errorMessage === 'string'
              ? `${errorCode}: ${errorMessage}`
              : errorMessage || (typeof errorCode === 'string' ? errorCode : 'Responses API request failed')
          throw new APIError(providerErrorMessage)
        }
        case 'response.error': {
          if (requireCompleted) throw Object.assign(new Error('Response failed'), { code: event.error?.code })
          throw new APIError(event.error?.message || 'Responses API request failed')
        }
        default:
          break
      }
      if (requireCompleted && completed) break
    }

    if (requireCompleted && !completed) throw new Error('chatgptSubscription.incomplete')
    for (const call of toolCalls.values()) emitToolCall(call)
    this.flushThinkTagBuffer(callbacks, thinkState)
    await callbacks.onComplete({
      content: accumulatedContent,
      reasoning: accumulatedReasoning || undefined,
      toolCalls: toolCalls.size > 0 ? Array.from(toolCalls.values()) : undefined,
      metadata: {
        model: modelId,
        ...(usage ? { usage } : {})
      }
    })
  }

  private extractResponsesText(outputItems: any[] | undefined): string {
    if (!Array.isArray(outputItems)) {
      return ''
    }

    const segments: string[] = []

    for (const item of outputItems) {
      if (item?.type !== 'message' || !Array.isArray(item.content)) {
        continue
      }

      for (const content of item.content) {
        if (content?.type === 'output_text' && typeof content.text === 'string') {
          segments.push(content.text)
        }
      }
    }

    return segments.join('')
  }

  private extractResponsesReasoning(outputItems: any[] | undefined): string {
    if (!Array.isArray(outputItems)) {
      return ''
    }

    const segments: string[] = []

    for (const item of outputItems) {
      if (item?.type !== 'reasoning') {
        continue
      }

      if (typeof item.content === 'string') {
        segments.push(item.content)
      }

      if (Array.isArray(item.summary)) {
        for (const summaryPart of item.summary) {
          if (typeof summaryPart?.text === 'string') {
            segments.push(summaryPart.text)
          }
        }
      }
    }

    return segments.join('\n').trim()
  }

  private extractResponsesToolCalls(outputItems: any[] | undefined): LLMResponse['toolCalls'] {
    if (!Array.isArray(outputItems)) {
      return undefined
    }

    const toolCalls = outputItems
      .filter((item) => item?.type === 'function_call')
      .map((item) => ({
        id: item.call_id || item.id || '',
        type: 'function' as const,
        function: {
          name: item.name || '',
          arguments: item.arguments || ''
        }
      }))

    return toolCalls.length > 0 ? toolCalls : undefined
  }

  private parseResponsesResponse(response: any, modelId: string): LLMResponse {
    const content = typeof response?.output_text === 'string'
      ? response.output_text
      : this.extractResponsesText(response?.output)
    const reasoning = this.extractResponsesReasoning(response?.output)
    const usage = normalizeResponsesUsage(response?.usage)

    return {
      content,
      reasoning: reasoning || undefined,
      toolCalls: this.extractResponsesToolCalls(response?.output),
      metadata: {
        model: modelId,
        ...(usage ? { usage } : {})
      }
    }
  }

  // ===== 错误检测辅助方法 =====

  /**
   * 检测是否为跨域错误
   * 从 service.ts.backup 迁移的逻辑 (L1048-1094)
   *
   * 功能说明:
   * - 区分跨域错误(CORS)和普通网络错误
   * - 只在浏览器环境中进行检测
   * - 通过URL origin对比和错误特征识别
   *
   * @param error 捕获的错误对象
   * @param baseURL API的baseURL
   * @returns true表示是跨域错误,false表示其他错误
   */
  private detectCrossOriginError(error: any, baseURL: string): boolean {
    // 非浏览器环境不存在跨域问题
    if (typeof window === 'undefined') {
      return false
    }

    try {
      const apiUrl = new URL(baseURL)
      const currentUrl = new URL(window.location.href)

      const errorString = error.toString()

      // 只有在不同origin且没有明显的DNS/连接错误时才认为是跨域
      const isDifferentOrigin = apiUrl.origin !== currentUrl.origin
      const hasNetworkError =
        errorString.includes('ERR_NAME_NOT_RESOLVED') ||
        errorString.includes('ERR_CONNECTION_REFUSED') ||
        errorString.includes('ERR_NETWORK_CHANGED') ||
        errorString.includes('ERR_INTERNET_DISCONNECTED') ||
        errorString.includes('ERR_EMPTY_RESPONSE')

      return isDifferentOrigin && !hasNetworkError
    } catch (urlError) {
      // URL解析失败,当作普通连接错误处理
      console.warn('[OpenAIAdapter] Failed to parse URL for CORS detection:', urlError)
      return false
    }
  }

  /**
   * 浏览器环境下，跨域请求强制使用 credentials='omit'
   * 避免部分兼容端点在 "Access-Control-Allow-Origin: *" 时被浏览器拦截。
   */
  private shouldForceCrossOriginCredentialOmit(input: RequestInfo | URL): boolean {
    if (typeof window === 'undefined') {
      return false
    }

    try {
      const requestURL = this.resolveRequestURL(input, window.location.href)
      return requestURL.origin !== window.location.origin
    } catch (error) {
      console.warn('[OpenAIAdapter] Failed to resolve request URL for credentials mode:', error)
      return false
    }
  }

  private resolveRequestURL(input: RequestInfo | URL, baseHref: string): URL {
    if (typeof input === 'string') {
      return new URL(input, baseHref)
    }

    if (input instanceof URL) {
      return new URL(input.toString(), baseHref)
    }

    if (typeof Request !== 'undefined' && input instanceof Request) {
      return new URL(input.url, baseHref)
    }

    return new URL(String(input), baseHref)
  }

  private sanitizeCrossOriginHeaders(headers?: HeadersInit): Headers | undefined {
    if (!headers) {
      return undefined
    }

    const source = new Headers(headers)
    const sanitized = new Headers()

    source.forEach((value, key) => {
      const normalizedKey = key.toLowerCase()

      // 精简 SDK 注入的诊断头，降低第三方网关 CORS 预检失败概率。
      if (
        normalizedKey.startsWith('x-stainless-') ||
        normalizedKey === 'user-agent' ||
        normalizedKey === 'content-length'
      ) {
        return
      }

      sanitized.set(key, value)
    })

    return sanitized
  }

  private stripAuthorizationHeader(headers?: HeadersInit): Headers | undefined {
    if (!headers) {
      return undefined
    }

    const source = new Headers(headers)
    const sanitized = new Headers()

    source.forEach((value, key) => {
      if (key.toLowerCase() === 'authorization') {
        return
      }

      sanitized.set(key, value)
    })

    return sanitized
  }

  private getCustomDefaultHeaders(config: TextModelConfig): Record<string, string> | undefined {
    const isCustomOpenAICompatible =
      this.getProvider().id === 'openai-compatible' ||
      config.providerMeta?.id === 'openai-compatible'

    if (!isCustomOpenAICompatible) {
      return undefined
    }

    return normalizeCustomRequestHeaders(config.connectionConfig?.customHeaders as any)
  }

  // ===== SDK实例创建（从service.ts迁移） =====

  /**
   * 创建OpenAI SDK实例
   * 从service.ts的getOpenAIInstance方法迁移
   *
   * @param config 模型配置
   * @param isStream 是否为流式请求
   * @returns OpenAI SDK实例
   */
  // NOTE: protected so OpenAI-compatible providers (e.g. Ollama) can tweak auth/baseURL
  // without re-implementing the whole chat/stream/tool plumbing.
  protected createOpenAIInstance(config: TextModelConfig, isStream: boolean = false): OpenAI {
    const apiKey = config.connectionConfig.apiKey || ''
    const hasApiKey = typeof apiKey === 'string' && apiKey.trim().length > 0

    // 处理baseURL，如果以'/chat/completions'结尾则去掉
    let processedBaseURL = config.connectionConfig.baseURL || this.getProvider().defaultBaseURL
    if (processedBaseURL?.endsWith('/chat/completions')) {
      processedBaseURL = processedBaseURL.slice(0, -'/chat/completions'.length)
    }

    // 创建OpenAI实例配置
    const defaultTimeout = isStream ? 90000 : 60000
    const timeout =
      config.paramOverrides?.timeout !== undefined
        ? (config.paramOverrides.timeout as number)
        : defaultTimeout

    const sdkConfig: any = {
      // The SDK rejects empty credentials before fetch. Optional-key providers
      // use an internal sentinel; the fetch wrapper below removes Authorization
      // whenever the user has not supplied a key.
      apiKey: hasApiKey || this.getProvider().requiresApiKey ? apiKey : 'not-required',
      baseURL: processedBaseURL,
      timeout: timeout,
      maxRetries: isStream ? 2 : 3
    }

    const customDefaultHeaders = this.getCustomDefaultHeaders(config)
    if (customDefaultHeaders) {
      sdkConfig.defaultHeaders = customDefaultHeaders
    }

    const runtimeFetch =
      typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined

    if (runtimeFetch && (!hasApiKey || typeof window !== 'undefined')) {
      sdkConfig.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
        let headers = init?.headers

        if (!hasApiKey) {
          headers = this.stripAuthorizationHeader(headers)
        }

        if (typeof window !== 'undefined' && this.shouldForceCrossOriginCredentialOmit(input)) {
          const sanitizedHeaders = this.sanitizeCrossOriginHeaders(headers)

          return runtimeFetch(input, {
            ...(init ?? {}),
            ...(sanitizedHeaders ? { headers: sanitizedHeaders } : {}),
            mode: init?.mode ?? 'cors',
            credentials: 'omit'
          })
        }

        if (headers !== init?.headers) {
          return runtimeFetch(input, {
            ...(init ?? {}),
            ...(headers ? { headers } : {})
          })
        }

        return runtimeFetch(input, init)
      }
    }

    // 浏览器环境检测
    if (typeof window !== 'undefined') {
      sdkConfig.dangerouslyAllowBrowser = true

      console.log('[OpenAIAdapter] Browser environment detected. Setting dangerouslyAllowBrowser=true.')
    }

    const instance = new OpenAI(sdkConfig)

    return instance
  }

  // ===== 核心方法实现 =====

  /**
   * 发送消息（结构化格式）
   * 从service.ts的sendOpenAIMessageStructured迁移 (L126-186)
   *
   * @param messages 消息数组
   * @param config 模型配置
   * @returns LLM响应
   * @throws SDK原始错误（保留完整堆栈）
   */
  protected async doSendMessage(messages: Message[], config: TextModelConfig): Promise<LLMResponse> {
    const openai = this.createOpenAIInstance(config, false)
    if (this.getRequestStyle(config) === 'responses') {
      try {
        return await this.sendResponsesMessage(openai, messages, config)
      } catch (error) {
        console.error('[OpenAIAdapter] Responses API call failed:', error)
        throw error
      }
    }

    // 从paramOverrides提取参数，排除特殊字段
    const {
      timeout, // 已在createOpenAIInstance中处理
      model: _paramModel, // 避免覆盖主model
      messages: _paramMessages, // 避免覆盖主messages
      ...restParams
    } = (config.paramOverrides || {}) as any

    const completionConfig: any = {
      model: config.modelMeta.id,
      messages: messages.map(toChatMessage),
      ...restParams // 展开其他参数
    }

    try {
      const response: any = await openai.chat.completions.create(completionConfig)
      return await this.parseCompletionResponse(response, config.modelMeta.id)
    } catch (error) {
      console.error('[OpenAIAdapter] API call failed:', error)
      throw error // 保留原始错误堆栈，不包装
    }
  }

  protected buildResponsesVideoInput(request: VideoUnderstandingRequest) {
    return [{
      role: 'user',
      content: [
        { type: 'input_text', text: request.prompt },
        { type: 'input_video', video_url: this.videoUrl(request.video) }
      ]
    }]
  }

  private videoUrl(video: VideoUnderstandingRequest['video']): string {
    return video.kind === 'url' ? video.url : `data:${video.mimeType};base64,${video.data}`
  }

  async sendVideoUnderstanding(request: VideoUnderstandingRequest, config: TextModelConfig): Promise<LLMResponse> {
    const client = this.createOpenAIInstance(config).withOptions({ maxRetries: 0 })
    if (this.getRequestStyle(config) === 'responses') {
      return this.sendResponsesMessage(client, [], config, this.buildResponsesVideoInput(request))
    }
    const { timeout: _timeout, model: _model, messages: _messages, stream: _stream,
      responseMimeType: _responseMimeType, ...params } = config.paramOverrides ?? {}
    // Compatible endpoints extend Chat Completions with video_url.
    const content = [
      { type: 'text' as const, text: request.prompt },
      { type: 'video_url' as const, video_url: { url: this.videoUrl(request.video) } }
    ]
    const response = await client.chat.completions.create({
      ...params, model: config.modelMeta.id,
      messages: [{ role: 'user', content: content as OpenAI.ChatCompletionContentPart[] }]
    })
    return this.parseCompletionResponse(response, config.modelMeta.id)
  }

  protected async doSendImageUnderstanding(
    request: ImageUnderstandingRequest,
    config: TextModelConfig
  ): Promise<LLMResponse> {
    const openai = this.createOpenAIInstance(config, false)
    const mergedParams = {
      ...(config.paramOverrides || {}),
      ...(request.paramOverrides || {})
    } as Record<string, unknown>

    if (this.getRequestStyle(config) === 'responses') {
      return await this.sendResponsesMessage(
        openai,
        [],
        config,
        this.buildResponsesImageUnderstandingInput(request),
        mergedParams
      )
    }

    const {
      timeout,
      model: _paramModel,
      messages: _paramMessages,
      stream: _paramStream,
      responseMimeType: _responseMimeType,
      ...restParams
    } = mergedParams as any

    const content = [
      {
        type: 'text',
        text: request.userPrompt
      },
      ...request.images.map((image) => ({
        type: 'image_url',
        image_url: {
          url: this.buildImageDataUrl(image)
        }
      }))
    ]

    const messages: any[] = []
    if (request.systemPrompt?.trim()) {
      messages.push({
        role: 'system',
        content: request.systemPrompt
      })
    }

    messages.push({
      role: 'user',
      content
    })

    const completionConfig: any = {
      model: config.modelMeta.id,
      messages,
      ...restParams
    }

    const response: any = await openai.chat.completions.create(completionConfig)
    return await this.parseCompletionResponse(response, config.modelMeta.id)
  }

  protected async doSendImageUnderstandingStream(
    request: ImageUnderstandingRequest,
    config: TextModelConfig,
    callbacks: StreamHandlers
  ): Promise<void> {
    try {
      const openai = this.createOpenAIInstance(config, true)
      const mergedParams = {
        ...(config.paramOverrides || {}),
        ...(request.paramOverrides || {})
      } as Record<string, unknown>

      if (this.getRequestStyle(config) === 'responses') {
        await this.sendResponsesMessageStream(
          openai,
          [],
          config,
          callbacks,
          undefined,
          this.buildResponsesImageUnderstandingInput(request),
          mergedParams
        )
        return
      }

      const {
        timeout,
        model: _paramModel,
        messages: _paramMessages,
        stream: _paramStream,
        responseMimeType: _responseMimeType,
        ...restParams
      } = mergedParams as any

      const content = [
        {
          type: 'text',
          text: request.userPrompt
        },
        ...request.images.map((image) => ({
          type: 'image_url',
          image_url: {
            url: this.buildImageDataUrl(image)
          }
        }))
      ]

      const messages: any[] = []
      if (request.systemPrompt?.trim()) {
        messages.push({
          role: 'system',
          content: request.systemPrompt
        })
      }

      messages.push({
        role: 'user',
        content
      })

      const completionConfig: any = {
        model: config.modelMeta.id,
        messages,
        stream: true,
        ...(this.shouldIncludeStreamUsage(config, restParams)
          ? { stream_options: { include_usage: true } }
          : {}),
        ...restParams
      }

      const stream = callbacks.signal
        ? await openai.chat.completions.create(completionConfig, { signal: callbacks.signal })
        : await openai.chat.completions.create(completionConfig)

      let accumulatedReasoning = ''
      let accumulatedContent = ''
      let usage: LLMTokenUsage | undefined
      const thinkState = { isInThinkMode: false, buffer: '' }

      for await (const chunk of stream as any) {
        usage = normalizeChatCompletionUsage(chunk?.usage) ?? usage
        const reasoningContent = chunk.choices?.[0]?.delta?.reasoning_content || ''
        if (reasoningContent) {
          accumulatedReasoning += reasoningContent
          callbacks.onReasoningToken?.(reasoningContent)
        }

        const textContent = chunk.choices?.[0]?.delta?.content || ''
        if (textContent) {
          accumulatedContent += textContent
          this.processStreamContentWithThinkTags(textContent, callbacks, thinkState)
        }
      }

      this.flushThinkTagBuffer(callbacks, thinkState)

      await callbacks.onComplete({
        content: accumulatedContent,
        reasoning: accumulatedReasoning || undefined,
        metadata: {
          model: config.modelMeta.id,
          ...(usage ? { usage } : {})
        }
      })
    } catch (error) {
      callbacks.onError(error instanceof Error ? error : new Error(String(error)))
      throw error
    }
  }

  protected async parseCompletionResponse(response: any, modelId: string): Promise<LLMResponse> {
    // 处理原始 SSE 字符串响应（某些 API 返回未解析的 SSE 格式）
    if (typeof response === 'string') {
      return this.parseSSEResponse(response, modelId)
    }

    // 检测是否为流式响应（某些 API 强制返回流式响应）
    if (this.isStreamResponse(response)) {
      return await this.consumeStreamResponse(response as AsyncIterable<any>, modelId)
    }

    // 处理响应中的 reasoning_content 和普通 content
    if (!response.choices || response.choices.length === 0) {
      throw new APIError('API returned invalid response: choices is empty or missing')
    }

    const choice = response.choices[0]
    if (!choice?.message) {
      throw new APIError('No valid response received')
    }

    let content = choice.message.content || ''
    let reasoning: string

    // 处理推理内容（如果存在）
    // SiliconFlow 等提供商在 choice.message 中并列提供 reasoning_content 字段
    if ((choice.message as any).reasoning_content) {
      reasoning = (choice.message as any).reasoning_content
    } else {
      // 检测并分离content中的think标签
      const processed = this.processThinkTags(content)
      content = processed.content
      reasoning = processed.reasoning || ''
    }

    const usage = normalizeChatCompletionUsage(response.usage)

    return {
      content: content,
      reasoning: reasoning || undefined,
      metadata: {
        model: modelId,
        finishReason: choice.finish_reason || undefined,
        ...(usage ? { usage } : {})
      }
    }
  }

  /**
   * 解析原始 SSE 字符串响应
   * 某些 OpenAI 兼容 API 会返回未解析的 SSE 格式字符串
   */
  private parseSSEResponse(sseString: string, modelId: string): LLMResponse {
    let accumulatedContent = ''
    let accumulatedReasoning = ''
    let finishReason: string | undefined
    let usage: LLMTokenUsage | undefined

    // 按行分割 SSE 数据
    const lines = sseString.split('\n')

    for (const line of lines) {
      const trimmed = line.trim()

      // 跳过空行
      if (!trimmed) {
        continue
      }

      // 跳过 [DONE] 标记（兼容 data: [DONE] 和 data:[DONE]）
      if (trimmed === 'data: [DONE]' || trimmed === 'data:[DONE]') {
        continue
      }

      // 解析 data: 前缀的行（兼容有无空格：data: 或 data:）
      if (trimmed.startsWith('data:')) {
        const jsonStr = trimmed.slice(5).trimStart() // 移除 'data:' 前缀和可能的前导空格
        if (!jsonStr) {
          continue
        }
        try {
          const chunk = JSON.parse(jsonStr)
          usage = normalizeChatCompletionUsage(chunk?.usage) ?? usage

          // 处理推理内容
          const reasoningContent = chunk.choices?.[0]?.delta?.reasoning_content || ''
          if (reasoningContent) {
            accumulatedReasoning += reasoningContent
          }

          // 处理主要内容
          const content = chunk.choices?.[0]?.delta?.content || ''
          if (content) {
            accumulatedContent += content
          }

          // 记录完成原因
          if (chunk.choices?.[0]?.finish_reason && chunk.choices[0].finish_reason !== '') {
            finishReason = chunk.choices[0].finish_reason
          }
        } catch (e) {
          // 忽略无法解析的 chunk
        }
      }
    }

    // 兜底：如果 SSE 解析未得到任何内容，尝试直接解析为 JSON
    if (!accumulatedContent && !accumulatedReasoning) {
      try {
        const fallbackJson = JSON.parse(sseString)
        // 尝试提取标准 OpenAI 响应格式
        const fallbackContent = fallbackJson.choices?.[0]?.message?.content || ''
        const fallbackReasoning = fallbackJson.choices?.[0]?.message?.reasoning_content || ''
        if (fallbackContent || fallbackReasoning) {
          const processed = this.processThinkTags(fallbackContent)
          const fallbackUsage = normalizeChatCompletionUsage(fallbackJson.usage)
          return {
            content: processed.content,
            reasoning: fallbackReasoning || processed.reasoning || undefined,
            metadata: {
              model: modelId,
              finishReason: fallbackJson.choices?.[0]?.finish_reason,
              ...(fallbackUsage ? { usage: fallbackUsage } : {})
            }
          }
        }
      } catch {
        // JSON 解析失败，继续抛出错误
      }
      // SSE 和 JSON 解析都失败，抛出明确错误
      throw new APIError(
        `SSE response parsing failed: unable to extract any content from response. First 200 chars: ${sseString.slice(0, 200)}`
      )
    }

    // 处理 think 标签
    const processed = this.processThinkTags(accumulatedContent)

    return {
      content: processed.content,
      reasoning: accumulatedReasoning || processed.reasoning || undefined,
      metadata: {
        model: modelId,
        finishReason,
        ...(usage ? { usage } : {})
      }
    }
  }

  /**
   * 检测响应是否为流式响应
   * 某些 OpenAI 兼容 API会强制返回流式响应
   */
  private isStreamResponse(response: any): boolean {
    // 首先检查是否为标准的非流式响应格式
    // 如果响应包含 choices 数组且第一个 choice 有 message 属性，则是非流式响应
    if (response && response.choices && Array.isArray(response.choices) && response.choices.length > 0) {
      const firstChoice = response.choices[0]
      // 非流式响应有 message 属性，流式响应有 delta 属性
      if (firstChoice && firstChoice.message !== undefined) {
        return false
      }
    }

    // 检测是否为异步迭代器（流式响应的特征）
    if (response && typeof response[Symbol.asyncIterator] === 'function') {
      return true
    }

    return false
  }

  /**
   * 消费流式响应并聚合为完整响应
   * 用于处理强制返回流式响应的 API
   */
  private async consumeStreamResponse(stream: AsyncIterable<any>, modelId: string): Promise<LLMResponse> {
    let accumulatedContent = ''
    let accumulatedReasoning = ''
    let finishReason: string | undefined
    let usage: LLMTokenUsage | undefined

    for await (const chunk of stream) {
      usage = normalizeChatCompletionUsage(chunk?.usage) ?? usage
      // 处理推理内容
      const reasoningContent = chunk.choices?.[0]?.delta?.reasoning_content || ''
      if (reasoningContent) {
        accumulatedReasoning += reasoningContent
      }

      // 处理主要内容
      const content = chunk.choices?.[0]?.delta?.content || ''
      if (content) {
        accumulatedContent += content
      }

      // 记录完成原因
      if (chunk.choices?.[0]?.finish_reason) {
        finishReason = chunk.choices[0].finish_reason
      }
    }

    // 处理 think 标签
    const processed = this.processThinkTags(accumulatedContent)

    return {
      content: processed.content,
      reasoning: accumulatedReasoning || processed.reasoning || undefined,
      metadata: {
        model: modelId,
        finishReason,
        ...(usage ? { usage } : {})
      }
    }
  }

  /**
   * 发送流式消息
   * 从service.ts的streamOpenAIMessage迁移 (L504-585)
   *
   * @param messages 消息数组
   * @param config 模型配置
   * @param callbacks 流式响应回调
   * @throws SDK原始错误（保留完整堆栈）
   */
  protected async doSendMessageStream(
    messages: Message[],
    config: TextModelConfig,
    callbacks: StreamHandlers
  ): Promise<void> {
    try {
      // 获取流式OpenAI实例
      const openai = this.createOpenAIInstance(config, true)
      if (this.getRequestStyle(config) === 'responses') {
        await this.sendResponsesMessageStream(openai, messages, config, callbacks)
        return
      }

      const completionConfig = this.buildChatStreamRequest(messages, config) as OpenAI.Chat.ChatCompletionCreateParamsStreaming

      // 直接使用流式响应
      const stream = callbacks.signal
        ? await openai.chat.completions.create(completionConfig, { signal: callbacks.signal })
        : await openai.chat.completions.create(completionConfig)

      // 累积内容
      let accumulatedReasoning = ''
      let accumulatedContent = ''
      let usage: LLMTokenUsage | undefined

      // think标签状态跟踪
      const thinkState = { isInThinkMode: false, buffer: '' }

      for await (const chunk of stream as any) {
        usage = normalizeChatCompletionUsage(chunk?.usage) ?? usage
        // 处理推理内容（SiliconFlow 等提供商在 delta 中提供 reasoning_content）
        const reasoningContent = chunk.choices?.[0]?.delta?.reasoning_content || ''
        if (reasoningContent) {
          accumulatedReasoning += reasoningContent

          // 如果有推理回调，发送推理内容
          if (callbacks.onReasoningToken) {
            callbacks.onReasoningToken(reasoningContent)
          }
        }

        // 处理主要内容
        const content = chunk.choices?.[0]?.delta?.content || ''
        if (content) {
          accumulatedContent += content

          // 使用流式think标签处理
          this.processStreamContentWithThinkTags(content, callbacks, thinkState)
        }
      }

      this.flushThinkTagBuffer(callbacks, thinkState)

      // 构建完整响应
      const response: LLMResponse = {
        content: accumulatedContent,
        reasoning: accumulatedReasoning || undefined,
        metadata: {
          model: config.modelMeta.id,
          ...(usage ? { usage } : {})
        }
      }

      await callbacks.onComplete(response)
    } catch (error) {
      console.error('[OpenAIAdapter] Stream error:', error)
      callbacks.onError(error instanceof Error ? error : new Error(String(error)))
      throw error // 保留原始错误堆栈
    }
  }

  /**
   * 发送支持工具调用的流式消息
   * 从service.ts的streamOpenAIMessageWithTools迁移 (L591-702)
   *
   * @param messages 消息数组
   * @param config 模型配置
   * @param tools 工具定义数组
   * @param callbacks 流式响应回调
   * @throws SDK原始错误（保留完整堆栈）
   */
  public async sendMessageStreamWithTools(
    messages: Message[],
    config: TextModelConfig,
    tools: ToolDefinition[],
    callbacks: StreamHandlers
  ): Promise<void> {
    try {
      // 获取流式OpenAI实例
      const openai = this.createOpenAIInstance(config, true)
      if (this.getRequestStyle(config) === 'responses') {
        await this.sendResponsesMessageStream(openai, messages, config, callbacks, tools)
        return
      }

      const {
        timeout,
        model: _paramModel,
        messages: _paramMessages,
        stream: _paramStream,
        tools: _paramTools,
        ...restParams
      } = (config.paramOverrides || {}) as any

      const completionConfig: any = {
        model: config.modelMeta.id,
        messages: messages.map(toChatMessage),
        tools: tools,
        tool_choice: 'auto',
        stream: true,
        ...(this.shouldIncludeStreamUsage(config, restParams)
          ? { stream_options: { include_usage: true } }
          : {}),
        ...restParams
      }

      const stream = callbacks.signal
        ? await openai.chat.completions.create(completionConfig, { signal: callbacks.signal })
        : await openai.chat.completions.create(completionConfig)

      let accumulatedReasoning = ''
      let accumulatedContent = ''
      let usage: LLMTokenUsage | undefined
      const toolCalls: ToolCall[] = []
      const emitToolCall = createToolCallEmitter(callbacks)
      const thinkState = { isInThinkMode: false, buffer: '' }

      for await (const chunk of stream as any) {
        usage = normalizeChatCompletionUsage(chunk?.usage) ?? usage
        // 处理推理内容
        const reasoningContent = chunk.choices?.[0]?.delta?.reasoning_content || ''
        if (reasoningContent) {
          accumulatedReasoning += reasoningContent
          if (callbacks.onReasoningToken) {
            callbacks.onReasoningToken(reasoningContent)
          }
        }

        // 处理工具调用
        const toolCallDeltas = chunk.choices?.[0]?.delta?.tool_calls
        if (toolCallDeltas) {
          for (const toolCallDelta of toolCallDeltas) {
            if (toolCallDelta.index !== undefined) {
              while (toolCalls.length <= toolCallDelta.index) {
                toolCalls.push({
                  id: '',
                  type: 'function' as const,
                  function: { name: '', arguments: '' }
                })
              }

              const currentToolCall = toolCalls[toolCallDelta.index]

              if (toolCallDelta.id) currentToolCall.id = toolCallDelta.id
              if (toolCallDelta.type) currentToolCall.type = toolCallDelta.type
              if (toolCallDelta.function) {
                if (toolCallDelta.function.name) {
                  currentToolCall.function.name += toolCallDelta.function.name
                }
                if (toolCallDelta.function.arguments) {
                  currentToolCall.function.arguments += toolCallDelta.function.arguments
                }

                // 当工具调用完整时，通知回调
                emitToolCall(currentToolCall, toolCallDelta.function.arguments || '')
              }
            }
          }
        }

        // 处理主要内容
        const content = chunk.choices?.[0]?.delta?.content || ''
        if (content) {
          accumulatedContent += content
          this.processStreamContentWithThinkTags(content, callbacks, thinkState)
        }
      }

      for (const call of toolCalls) emitToolCall(call)
      this.flushThinkTagBuffer(callbacks, thinkState)

      const response: LLMResponse = {
        content: accumulatedContent,
        reasoning: accumulatedReasoning || undefined,
        toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
        metadata: {
          model: config.modelMeta.id,
          ...(usage ? { usage } : {})
        }
      }

      await callbacks.onComplete(response)
    } catch (error) {
      console.error('[OpenAIAdapter] Stream with tools error:', error)
      callbacks.onError(error instanceof Error ? error : new Error(String(error)))
      throw error // 保留原始错误堆栈
    }
  }
}
