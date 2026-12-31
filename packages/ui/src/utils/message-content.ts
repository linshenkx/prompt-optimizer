import type { ConversationMessage } from '@prompt-optimizer/core'

/** Copy message data across the history boundary without leaking version or UI state. */
export function copyConversationMessage(message: ConversationMessage) {
  const { id, role, content, originalContent, name, tool_calls, tool_call_id } = message
  return {
    id: id ?? '',
    role,
    content,
    originalContent,
    ...(name !== undefined && { name }),
    ...(tool_call_id !== undefined && { tool_call_id }),
    ...(Array.isArray(tool_calls) && {
      tool_calls: tool_calls.map(call => ({ ...call, function: { ...call.function } })),
    }),
  }
}

const isTextPart = (part: unknown): part is { type: 'text'; text: string } => {
  if (!part || typeof part !== 'object') return false
  const { type, text } = part as { type?: unknown; text?: unknown }
  return type === 'text' && typeof text === 'string'
}

/**
 * Text of an imported message. OpenAI-style content can also be null or a list of parts.
 * A list with anything but text parts is kept as JSON, so that nothing is dropped.
 */
export function messageContentToText(content: unknown): string {
  if (typeof content === 'string') return content
  if (content == null) return ''
  if (Array.isArray(content) && content.length > 0 && content.every(isTextPart)) {
    return content.map((part) => part.text).join('\n')
  }

  try {
    return typeof content === 'object' ? JSON.stringify(content) : String(content)
  } catch {
    return String(content)
  }
}
