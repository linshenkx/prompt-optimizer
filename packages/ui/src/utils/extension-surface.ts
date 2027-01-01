export type ExtensionActionDefaultTarget = 'sidepanel' | 'tab'

export type PendingExtensionActionType = 'optimize' | 'save-favorite'

export interface PendingExtensionAction {
  id: string
  type: PendingExtensionActionType
  text: string
  createdAt: number
}

export const EXTENSION_ACTION_TARGET_KEY = 'promptOptimizer:actionDefaultTarget'
export const EXTENSION_PENDING_ACTION_KEY = 'promptOptimizer:pendingAction'
export const EXTENSION_SIDEPANEL_ONBOARDING_DISMISSED_KEY = 'promptOptimizer:sidepanelOnboardingDismissed'

interface ChromeStorageAreaLike {
  get: (keys: string | string[]) => Promise<Record<string, unknown>>
  set: (items: Record<string, unknown>) => Promise<void>
  remove: (keys: string | string[]) => Promise<void>
}

interface ChromeStorageChangeLike {
  oldValue?: unknown
  newValue?: unknown
}

interface ChromeExtensionApiLike {
  runtime?: {
    id?: string
    getURL?: (path: string) => string
  }
  storage?: {
    local?: ChromeStorageAreaLike
    session?: ChromeStorageAreaLike
    onChanged?: {
      addListener: (listener: (changes: Record<string, ChromeStorageChangeLike>, areaName: string) => void) => void
      removeListener: (listener: (changes: Record<string, ChromeStorageChangeLike>, areaName: string) => void) => void
    }
  }
  tabs?: {
    create?: (createProperties: { url: string }) => Promise<unknown> | void
  }
  windows?: {
    getCurrent?: () => Promise<{ id?: number }>
  }
  sidePanel?: {
    close?: (options: { windowId?: number; tabId?: number }) => Promise<void>
  }
}

const getChromeApi = (): ChromeExtensionApiLike | undefined => {
  if (typeof globalThis === 'undefined') return undefined
  return (globalThis as { chrome?: ChromeExtensionApiLike }).chrome
}

export const isChromeExtensionRuntime = (): boolean => {
  const chromeApi = getChromeApi()
  return Boolean(
    chromeApi?.runtime?.id &&
    typeof window !== 'undefined' &&
    window.location.protocol === 'chrome-extension:',
  )
}

export const isExtensionSidePanelSurface = (): boolean => {
  if (typeof window === 'undefined') return false
  if (document.documentElement?.dataset?.extensionSurface === 'sidepanel') return true
  try {
    return new URLSearchParams(window.location.search).get('surface') === 'sidepanel'
  } catch {
    return false
  }
}

const parsePendingAction = (raw: unknown): PendingExtensionAction | null => {
  if (!raw || typeof raw !== 'object') return null
  const candidate = raw as Partial<PendingExtensionAction>
  if (typeof candidate.id !== 'string' || !candidate.id.trim()) return null
  if (candidate.type !== 'optimize' && candidate.type !== 'save-favorite') return null
  if (typeof candidate.text !== 'string' || !candidate.text.trim()) return null
  return {
    id: candidate.id,
    type: candidate.type,
    text: candidate.text,
    createdAt: typeof candidate.createdAt === 'number' ? candidate.createdAt : Date.now(),
  }
}

export const readExtensionActionDefaultTarget = async (): Promise<ExtensionActionDefaultTarget | null> => {
  if (!isChromeExtensionRuntime()) return null
  const local = getChromeApi()?.storage?.local
  if (!local?.get) return null
  try {
    const result = await local.get(EXTENSION_ACTION_TARGET_KEY)
    return result?.[EXTENSION_ACTION_TARGET_KEY] === 'tab' ? 'tab' : 'sidepanel'
  } catch (error) {
    console.warn('[ExtensionSurface] Failed to read action default target:', error)
    return 'sidepanel'
  }
}

export const writeExtensionActionDefaultTarget = async (
  target: ExtensionActionDefaultTarget,
): Promise<boolean> => {
  if (!isChromeExtensionRuntime()) return false
  const local = getChromeApi()?.storage?.local
  if (!local?.set) return false
  try {
    await local.set({ [EXTENSION_ACTION_TARGET_KEY]: target })
    return true
  } catch (error) {
    console.warn('[ExtensionSurface] Failed to write action default target:', error)
    return false
  }
}

export const readSidePanelOnboardingDismissed = async (): Promise<boolean> => {
  const local = getChromeApi()?.storage?.local
  if (isChromeExtensionRuntime() && local?.get) {
    try {
      const result = await local.get(EXTENSION_SIDEPANEL_ONBOARDING_DISMISSED_KEY)
      return result?.[EXTENSION_SIDEPANEL_ONBOARDING_DISMISSED_KEY] === true
    } catch {
      return false
    }
  }
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(EXTENSION_SIDEPANEL_ONBOARDING_DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

export const writeSidePanelOnboardingDismissed = async (dismissed: boolean): Promise<boolean> => {
  const local = getChromeApi()?.storage?.local
  if (isChromeExtensionRuntime() && local?.set) {
    try {
      await local.set({ [EXTENSION_SIDEPANEL_ONBOARDING_DISMISSED_KEY]: dismissed })
      return true
    } catch {
      return false
    }
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(EXTENSION_SIDEPANEL_ONBOARDING_DISMISSED_KEY, dismissed ? '1' : '0')
      return true
    }
  } catch {
    // ignore storage failures
  }
  return false
}

export const consumePendingExtensionAction = async (): Promise<PendingExtensionAction | null> => {
  const session = getChromeApi()?.storage?.session
  if (!session?.get) return null
  try {
    const result = await session.get(EXTENSION_PENDING_ACTION_KEY)
    const action = parsePendingAction(result?.[EXTENSION_PENDING_ACTION_KEY])
    if (action) {
      await session.remove(EXTENSION_PENDING_ACTION_KEY).catch(() => {})
    }
    return action
  } catch (error) {
    console.warn('[ExtensionSurface] Failed to consume pending extension action:', error)
    return null
  }
}

export const subscribePendingExtensionActions = (
  onAction: (action: PendingExtensionAction) => void,
): (() => void) => {
  const chromeApi = getChromeApi()
  const onChanged = chromeApi?.storage?.onChanged
  const session = chromeApi?.storage?.session
  if (!onChanged?.addListener) return () => {}

  const listener = (changes: Record<string, ChromeStorageChangeLike>, areaName: string) => {
    if (areaName !== 'session') return
    const change = changes[EXTENSION_PENDING_ACTION_KEY]
    if (!change?.newValue) return
    const action = parsePendingAction(change.newValue)
    if (!action) return
    if (session?.remove) {
      void session.remove(EXTENSION_PENDING_ACTION_KEY).catch(() => {})
    }
    onAction(action)
  }

  onChanged.addListener(listener)
  return () => {
    onChanged.removeListener(listener)
  }
}

export const subscribeExtensionActionDefaultTarget = (
  onChange: (target: ExtensionActionDefaultTarget) => void,
): (() => void) => {
  const onChanged = getChromeApi()?.storage?.onChanged
  if (!onChanged?.addListener) return () => {}

  const listener = (changes: Record<string, ChromeStorageChangeLike>, areaName: string) => {
    if (areaName !== 'local') return
    const change = changes[EXTENSION_ACTION_TARGET_KEY]
    if (!change) return
    onChange(change.newValue === 'tab' ? 'tab' : 'sidepanel')
  }

  onChanged.addListener(listener)
  return () => {
    onChanged.removeListener(listener)
  }
}

export const buildExtensionFullTabUrl = (hashPath: string): string => {
  const normalizedPath = hashPath.startsWith('/') ? hashPath : `/${hashPath}`
  const chromeApi = getChromeApi()
  if (chromeApi?.runtime?.getURL) {
    return chromeApi.runtime.getURL(`index.html#${normalizedPath}`)
  }
  const base = typeof window !== 'undefined'
    ? new URL('index.html', window.location.href).href
    : 'index.html'
  return `${base}#${normalizedPath}`
}

export const openExtensionFullTab = async (
  hashPath: string,
  options: { closeSidePanel?: boolean } = {},
): Promise<boolean> => {
  const url = buildExtensionFullTabUrl(hashPath)
  const chromeApi = getChromeApi()
  try {
    if (chromeApi?.tabs?.create) {
      await chromeApi.tabs.create({ url })
    } else if (typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer')
    } else {
      return false
    }
  } catch (error) {
    console.warn('[ExtensionSurface] Failed to open full tab:', error)
    return false
  }

  if (options.closeSidePanel && isExtensionSidePanelSurface()) {
    try {
      const currentWindow = await chromeApi?.windows?.getCurrent?.()
      if (chromeApi?.sidePanel?.close && typeof currentWindow?.id === 'number') {
        await chromeApi.sidePanel.close({ windowId: currentWindow.id })
        return true
      }
    } catch {
      // Fall back to window.close() on Chrome < 141 where sidePanel.close is unavailable.
    }
    try {
      if (typeof window !== 'undefined') {
        window.close()
      }
    } catch {
      // Ignore environments where window.close() is disallowed.
    }
  }

  return true
}

export const deriveFavoriteTitleFromSelection = (text: string, maxLength = 36): string => {
  const firstLine = text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .find((line) => line.length > 0)

  if (!firstLine) return ''
  if (firstLine.length <= maxLength) return firstLine
  return `${firstLine.slice(0, maxLength - 1).trimEnd()}…`
}
