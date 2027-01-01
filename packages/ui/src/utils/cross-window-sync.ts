import type { SubModeKey } from '../stores/session/sessionKeys'

export const CROSS_WINDOW_SYNC_CHANNEL = 'prompt-optimizer:sync'

export type CrossWindowSyncPayload =
  | { type: 'session-saved'; key: SubModeKey }
  | { type: 'favorites-updated'; favoriteId?: string }
  | { type: 'models-updated'; kind: 'text' | 'image' }
  | { type: 'templates-updated' }
  | { type: 'history-updated' }

export type CrossWindowSyncMessage = CrossWindowSyncPayload & {
  senderId: string
  timestamp: number
}

const windowSenderId = (() => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `win-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
})()

let sharedChannel: BroadcastChannel | null = null

const getBroadcastChannel = (): BroadcastChannel | null => {
  if (typeof BroadcastChannel === 'undefined') return null
  if (!sharedChannel) {
    try {
      sharedChannel = new BroadcastChannel(CROSS_WINDOW_SYNC_CHANNEL)
    } catch {
      return null
    }
  }
  return sharedChannel
}

export const getCrossWindowSenderId = (): string => windowSenderId

export const broadcastCrossWindowSync = (payload: CrossWindowSyncPayload): void => {
  const channel = getBroadcastChannel()
  if (!channel) return
  try {
    const message: CrossWindowSyncMessage = {
      ...payload,
      senderId: windowSenderId,
      timestamp: Date.now(),
    }
    channel.postMessage(message)
  } catch {
    // Best-effort sync; ignore closed/unsupported channels.
  }
}

export const subscribeCrossWindowSync = (
  handler: (message: CrossWindowSyncMessage) => void,
): (() => void) => {
  if (typeof BroadcastChannel === 'undefined') return () => {}
  let channel: BroadcastChannel
  try {
    channel = new BroadcastChannel(CROSS_WINDOW_SYNC_CHANNEL)
  } catch {
    return () => {}
  }

  const onMessage = (event: MessageEvent<unknown>) => {
    const data = event.data
    if (!data || typeof data !== 'object') return
    const message = data as Partial<CrossWindowSyncMessage>
    if (typeof message.senderId !== 'string' || message.senderId === windowSenderId) return
    if (typeof message.type !== 'string') return
    handler(message as CrossWindowSyncMessage)
  }

  channel.addEventListener('message', onMessage)
  return () => {
    channel.removeEventListener('message', onMessage)
    try {
      channel.close()
    } catch {
      // Ignore close errors.
    }
  }
}
