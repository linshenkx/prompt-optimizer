import type { StandardMessage } from '../types'

const ROLES: readonly unknown[] = ['system', 'user', 'assistant', 'tool'] satisfies StandardMessage['role'][]

/**
 * Role of an imported message. Newer OpenAI requests use "developer" for the system prompt.
 * Any other role the editor does not know becomes a user message.
 */
export function toMessageRole(role: unknown): StandardMessage['role'] {
  if (role === 'developer') return 'system'
  return ROLES.includes(role) ? (role as StandardMessage['role']) : 'user'
}
