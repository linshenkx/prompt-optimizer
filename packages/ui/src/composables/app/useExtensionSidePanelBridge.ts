import { nextTick, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import type { IPreferenceService } from '@prompt-optimizer/core'
import { observeSessionSaves } from '../../stores/session/sessionPersistence'
import type { SessionManagerApi, SubModeKey } from '../../stores/session/useSessionManager'
import { useWorkspaceViewState } from '../ui/useWorkspaceViewState'
import { useToast } from '../ui/useToast'
import type { SaveFavoriteData } from './useAppFavorite'
import {
  consumePendingExtensionAction,
  deriveFavoriteTitleFromSelection,
  isChromeExtensionRuntime,
  isExtensionSidePanelSurface,
  openExtensionFullTab,
  readExtensionActionDefaultTarget,
  subscribeExtensionActionDefaultTarget,
  subscribePendingExtensionActions,
  writeExtensionActionDefaultTarget,
  type ExtensionActionDefaultTarget,
  type PendingExtensionAction,
} from '../../utils/extension-surface'
import {
  broadcastCrossWindowSync,
  subscribeCrossWindowSync,
} from '../../utils/cross-window-sync'
import { dispatchFavoriteUpdatedEvent } from '../../utils/favorite-events'

type TextPromptSession = {
  prompt: string
  updatePrompt: (prompt: string) => void
}

export interface UseExtensionSidePanelBridgeOptions {
  isReady: Ref<boolean>
  getPreferenceService: () => IPreferenceService | undefined
  getCurrentRoutePath: () => string
  getCurrentRouteFullPath: () => string
  navigateToSubModeKey: (toKey: SubModeKey, opts?: { replace?: boolean }) => Promise<unknown>
  sessionManager: SessionManagerApi
  basicSystemSession: TextPromptSession
  basicUserSession: TextPromptSession
  proVariableSession: TextPromptSession
  handleSaveFavorite: (data: SaveFavoriteData) => void
  refreshTextModels: () => Promise<void>
  isWorkspaceBusy: () => boolean
  t: (key: string, params?: Record<string, unknown>) => string
}

const TEXT_TARGET_ROUTE_MAP: Record<string, SubModeKey> = {
  '/basic/system': 'basic-system',
  '/basic/user': 'basic-user',
  '/pro/variable': 'pro-variable',
}

export function useExtensionSidePanelBridge(options: UseExtensionSidePanelBridgeOptions) {
  const toast = useToast()
  const isSidePanelSurface = ref(isExtensionSidePanelSurface())
  const extensionActionTarget = ref<ExtensionActionDefaultTarget | null>(null)
  const pendingSelection = ref<PendingExtensionAction | null>(null)
  const pendingTargetKey = ref<SubModeKey>('basic-user')
  const consumedActionIds = new Set<string>()
  let queuedAction: PendingExtensionAction | null = null
  let stopPendingActions: (() => void) | undefined
  let stopTargetChanges: (() => void) | undefined
  let stopCrossWindowSync: (() => void) | undefined
  let stopSaveObserver: (() => void) | undefined

  const getTextSessionByKey = (key: SubModeKey): TextPromptSession => {
    if (key === 'basic-system') return options.basicSystemSession
    if (key === 'pro-variable') return options.proVariableSession
    return options.basicUserSession
  }

  const focusOptimizeInputRegion = (key: SubModeKey) => {
    const viewKey = key === 'basic-system'
      ? 'system'
      : key === 'basic-user'
        ? 'user'
        : key === 'pro-variable'
          ? 'pro-variable'
          : null
    if (!viewKey) return
    const view = useWorkspaceViewState(viewKey)
    view.region.value = 'optimize'
    view.inputCollapsed.value = false
  }

  const resolveOptimizeTargetKey = (): SubModeKey => {
    const currentPath = options.getCurrentRoutePath()
    return TEXT_TARGET_ROUTE_MAP[currentPath] ?? 'basic-user'
  }

  const applyPendingAction = async (action: PendingExtensionAction) => {
    if (consumedActionIds.has(action.id)) return
    consumedActionIds.add(action.id)
    if (consumedActionIds.size > 50) {
      const oldest = consumedActionIds.values().next().value
      if (oldest) consumedActionIds.delete(oldest)
    }

    if (action.type === 'save-favorite') {
      options.handleSaveFavorite({
        content: action.text,
        originalContent: undefined,
        prefill: {
          title: deriveFavoriteTitleFromSelection(action.text),
        },
      })
      return
    }

    const targetKey = resolveOptimizeTargetKey()
    const currentPath = options.getCurrentRoutePath()
    const targetPath = targetKey === 'basic-system'
      ? '/basic/system'
      : targetKey === 'pro-variable'
        ? '/pro/variable'
        : '/basic/user'

    if (currentPath !== targetPath) {
      await options.navigateToSubModeKey(targetKey)
      await nextTick()
    }

    focusOptimizeInputRegion(targetKey)
    const session = getTextSessionByKey(targetKey)
    const existing = (session.prompt || '').trim()
    if (!existing) {
      session.updatePrompt(action.text)
      toast.success(options.t('workspace.selectionInserted'))
      return
    }

    pendingTargetKey.value = targetKey
    pendingSelection.value = action
  }

  const enqueueOrApplyAction = (action: PendingExtensionAction | null) => {
    if (!action) return
    if (!options.isReady.value) {
      queuedAction = action
      return
    }
    void applyPendingAction(action)
  }

  const replaceWithPendingSelection = () => {
    const action = pendingSelection.value
    if (!action) return
    const targetKey = pendingTargetKey.value
    focusOptimizeInputRegion(targetKey)
    getTextSessionByKey(targetKey).updatePrompt(action.text)
    pendingSelection.value = null
    toast.success(options.t('workspace.selectionInserted'))
  }

  const appendPendingSelection = () => {
    const action = pendingSelection.value
    if (!action) return
    const targetKey = pendingTargetKey.value
    focusOptimizeInputRegion(targetKey)
    const session = getTextSessionByKey(targetKey)
    const current = session.prompt || ''
    const separator = current.trim().length > 0 ? '\n\n' : ''
    session.updatePrompt(`${current}${separator}${action.text}`)
    pendingSelection.value = null
    toast.success(options.t('workspace.selectionInserted'))
  }

  const dismissPendingSelection = () => {
    pendingSelection.value = null
  }

  const updateExtensionActionTarget = async (target: ExtensionActionDefaultTarget) => {
    const previous = extensionActionTarget.value
    extensionActionTarget.value = target
    const ok = await writeExtensionActionDefaultTarget(target)
    if (!ok) {
      extensionActionTarget.value = previous
    }
  }

  const openCurrentInFullTab = async () => {
    const saved = await options.sessionManager.saveAllSessions()
    if (!saved) {
      toast.warning(options.t('workspace.saveBeforeOpenTabFailed'))
      return
    }
    await openExtensionFullTab(options.getCurrentRouteFullPath(), {
      closeSidePanel: isSidePanelSurface.value,
    })
  }

  const copyConflictDraft = async (key: SubModeKey) => {
    const draft = options.sessionManager.getSessionDraftText(key)
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(draft)
        toast.success(options.t('workspace.conflictDraftCopied'))
      } else {
        toast.error(options.t('favorites.manager.actions.copyFailed'))
      }
    } catch {
      toast.error(options.t('favorites.manager.actions.copyFailed'))
    }
  }

  const reloadConflictSession = async (key: SubModeKey) => {
    const reloaded = await options.sessionManager.reloadConflictedSession(key)
    if (reloaded) {
      toast.success(options.t('workspace.conflictReloaded'))
    }
  }

  const attachSaveBroadcastObserver = (service: IPreferenceService | undefined) => {
    stopSaveObserver?.()
    stopSaveObserver = undefined
    if (!service) return
    stopSaveObserver = observeSessionSaves(service, (key) => (saved) => {
      if (saved) {
        broadcastCrossWindowSync({ type: 'session-saved', key })
      }
    })
  }

  watch(
    () => options.getPreferenceService(),
    (service) => {
      attachSaveBroadcastObserver(service)
    },
    { immediate: true },
  )

  const pendingSyncKeys = new Set<SubModeKey>()

  const flushPendingSyncKeys = () => {
    if (!options.isReady.value || pendingSyncKeys.size === 0) return
    const keys = Array.from(pendingSyncKeys)
    pendingSyncKeys.clear()
    for (const key of keys) {
      void options.sessionManager.syncSubModeSessionFromOtherWindow(
        key,
        options.isWorkspaceBusy(),
      )
    }
  }

  watch(
    options.isReady,
    async (ready) => {
      if (!ready) return
      flushPendingSyncKeys()
      if (queuedAction) {
        const next = queuedAction
        queuedAction = null
        await applyPendingAction(next)
        return
      }
      const pending = await consumePendingExtensionAction()
      if (pending) {
        await applyPendingAction(pending)
      }
    },
    { immediate: true },
  )

  onMounted(async () => {
    isSidePanelSurface.value = isExtensionSidePanelSurface()
    // Subscribe synchronously before awaiting storage reads so early broadcasts are not dropped.
    stopPendingActions = subscribePendingExtensionActions((action) => {
      enqueueOrApplyAction(action)
    })
    stopCrossWindowSync = subscribeCrossWindowSync((message) => {
      if (message.type === 'session-saved') {
        if (!options.isReady.value) {
          pendingSyncKeys.add(message.key)
          return
        }
        void options.sessionManager.syncSubModeSessionFromOtherWindow(
          message.key,
          options.isWorkspaceBusy(),
        )
      } else if (message.type === 'favorites-updated') {
        dispatchFavoriteUpdatedEvent(message.favoriteId || 'sync', { localOnly: true })
      } else if (message.type === 'models-updated') {
        void options.refreshTextModels()
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('video-workspace-refresh-models'))
          window.dispatchEvent(new Event('basic-workspace-refresh-text-models'))
          window.dispatchEvent(new Event('pro-workspace-refresh-text-models'))
          window.dispatchEvent(new Event('image-workspace-refresh-text-models'))
          if (message.kind === 'image') {
            window.dispatchEvent(new Event('image-workspace-refresh-image-models'))
          }
        }
      } else if (message.type === 'templates-updated') {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('basic-workspace-refresh-templates'))
          window.dispatchEvent(new Event('pro-workspace-refresh-templates'))
          window.dispatchEvent(new Event('image-workspace-refresh-templates'))
          window.dispatchEvent(new Event('video-workspace-refresh-templates'))
        }
      } else if (message.type === 'history-updated') {
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new Event('prompt-optimizer:history-refresh'))
        }
      }
    })
    if (isChromeExtensionRuntime()) {
      extensionActionTarget.value = await readExtensionActionDefaultTarget()
      stopTargetChanges = subscribeExtensionActionDefaultTarget((target) => {
        extensionActionTarget.value = target
      })
    }
  })

  onBeforeUnmount(() => {
    stopPendingActions?.()
    stopTargetChanges?.()
    stopCrossWindowSync?.()
    stopSaveObserver?.()
  })

  return {
    isSidePanelSurface,
    extensionActionTarget,
    pendingSelection,
    replaceWithPendingSelection,
    appendPendingSelection,
    dismissPendingSelection,
    updateExtensionActionTarget,
    openCurrentInFullTab,
    copyConflictDraft,
    reloadConflictSession,
  }
}
