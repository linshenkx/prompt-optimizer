import type { Content, FunctionCall, Part } from '@google/genai'
import { RequestConfigError } from '../errors'
import type { Message, ToolCall } from '../types'

/**
 * 转换 Gemini 的 FunctionCall 为标准的 ToolCall 格式
 *
 * @param functionCalls Gemini 返回的函数调用数组
 * @param parts 本次响应的原始内容，用于保留每个调用的签名
 * @returns 标准格式的工具调用数组
 */
export function toGeminiToolCalls(functionCalls: FunctionCall[], parts: Part[] = []): ToolCall[] {
  if (!functionCalls || functionCalls.length === 0) {
    return []
  }

  // The SDK's functionCalls getter drops metadata from the containing parts.
  const callParts = parts.filter(part => part.functionCall)
  return functionCalls.map((fc, index) => ({
    ...(callParts[index]?.thoughtSignature
      ? { geminiThoughtSignature: callParts[index].thoughtSignature }
      : {}),
    id: fc.id || `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
    type: 'function' as const,
    function: {
      name: fc.name || '',
      arguments: JSON.stringify(fc.args || {})
    }
  }))
}

/**
 * 格式化消息为新版 SDK 的 Content 格式
 * 新版 SDK 使用标准的 Content[] 格式，不再需要区分 history 和 last message
 *
 * @param messages 消息数组
 * @returns Content[] 格式的消息
 */
export function formatGeminiMessages(messages: Message[]): Content[] {
  const formattedContents: Content[] = []

  for (let index = 0; index < messages.length; index++) {
    const msg = messages[index]
    if (msg.role === 'system') continue
    if (msg.role === 'tool') {
      throw new RequestConfigError('Tool result needs a matching tool_call_id')
    }
    if (msg.role !== 'assistant' || !msg.tool_calls?.length) {
      formattedContents.push({ role: msg.role === 'assistant' ? 'model' : 'user', parts: [{ text: msg.content }] })
      continue
    }

    const parts: Part[] = msg.content ? [{ text: msg.content }] : []
    for (const call of msg.tool_calls) {
      let args: unknown
      try {
        args = JSON.parse(call.function.arguments)
      } catch {
        throw new RequestConfigError('Tool arguments must be valid JSON')
      }
      if (!args || typeof args !== 'object' || Array.isArray(args)) {
        throw new RequestConfigError('Tool arguments must be a JSON object')
      }
      parts.push({
        functionCall: { id: call.id, name: call.function.name, args: args as Record<string, unknown> },
        ...(call.geminiThoughtSignature ? { thoughtSignature: call.geminiThoughtSignature } : {})
      })
    }
    formattedContents.push({ role: 'model', parts })

    // Parallel results may arrive out of order. Gemini expects one response
    // turn in call order, even when several calls share the same name.
    const results = new Map<string, string>()
    while (messages[index + 1]?.role === 'tool') {
      const result = messages[++index]
      if (!result.tool_call_id || results.has(result.tool_call_id)) {
        throw new RequestConfigError('Tool results require a unique tool_call_id')
      }
      results.set(result.tool_call_id, result.content)
    }
    const responses = msg.tool_calls.map(call => {
      const output = results.get(call.id)
      if (output === undefined) throw new RequestConfigError('Missing result for tool_call_id')
      results.delete(call.id)
      return { functionResponse: { id: call.id, name: call.function.name, response: { output } } }
    })
    if (results.size) throw new RequestConfigError('Unmatched tool_call_id')
    formattedContents.push({ role: 'user', parts: responses })
  }

  return formattedContents
}
