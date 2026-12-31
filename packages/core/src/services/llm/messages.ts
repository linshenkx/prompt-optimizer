import type { Message } from './types'

// A function call or its matching result can be a complete turn without text.
export function toolMessageFields(message: Message) {
  if (message.role === 'assistant' && Array.isArray(message.tool_calls) && message.tool_calls.length) {
    return { tool_calls: message.tool_calls }
  }
  if (message.role === 'tool' && message.tool_call_id) {
    return { tool_call_id: message.tool_call_id }
  }
}

// Keep editor-only fields such as the local message ID and originalContent off the wire.
export function toModelMessage(message: Message): Message {
  return { role: message.role, content: message.content, ...toolMessageFields(message) }
}

// Keep Gemini's opaque replay metadata out of Chat Completions requests.
export function toChatCompletionMessage(message: Message): Message {
  const result = toModelMessage(message)
  if (!result.tool_calls?.some(call => call.geminiThoughtSignature !== undefined)) return result
  return {
    ...result,
    tool_calls: result.tool_calls.map(({ geminiThoughtSignature: _signature, ...call }) => call)
  }
}
