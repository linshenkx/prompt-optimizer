<template>
  <NConfigProvider :theme="naiveTheme" :theme-overrides="themeOverrides">
    <ToastUI>
      <div class="sp-shell" data-testid="sp-shell">
        <header class="sp-header">
          <nav class="sp-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              class="sp-tab"
              :aria-selected="activeTab === 'optimize'"
              data-testid="sp-tab-optimize"
              @click="activeTab = 'optimize'"
            >
              {{ t('workspace.sidepanel.tabOptimize') }}
            </button>
            <button
              type="button"
              role="tab"
              class="sp-tab"
              :aria-selected="activeTab === 'favorites'"
              data-testid="sp-tab-favorites"
              @click="activeTab = 'favorites'"
            >
              {{ t('workspace.sidepanel.tabFavorites') }}
            </button>
          </nav>

          <div class="sp-header-actions">
            <NPopover trigger="click" placement="bottom-end" :show-arrow="false">
              <template #trigger>
                <NButton
                  quaternary
                  size="small"
                  class="sp-icon-btn"
                  :title="t('workspace.sidepanel.settings')"
                  :aria-label="t('workspace.sidepanel.settings')"
                  data-testid="sp-settings-trigger"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="3" />
                    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
                  </svg>
                </NButton>
              </template>

              <div class="sp-settings-popover" data-testid="sp-settings-popover">
                <div class="sp-settings-row">
                  <span>{{ t('workspace.theme') }}</span>
                  <ThemeToggleUI />
                </div>
                <div class="sp-settings-row">
                  <span>{{ t('workspace.language') }}</span>
                  <LanguageSwitchDropdown />
                </div>
                <div v-if="actionDefaultTarget" class="sp-settings-col" data-testid="extension-default-open-preference">
                  <span class="sp-settings-label">{{ t('workspace.extensionDefaultOpen') }}</span>
                  <div class="sp-settings-toggle" role="group" :aria-label="t('workspace.extensionDefaultOpen')">
                    <button
                      type="button"
                      class="sp-settings-option"
                      :aria-pressed="actionDefaultTarget === 'sidepanel'"
                      data-testid="extension-default-open-sidepanel"
                      @click="updateActionDefaultTarget('sidepanel')"
                    >
                      {{ t('workspace.extensionSurfaceSidePanel') }}
                    </button>
                    <button
                      type="button"
                      class="sp-settings-option"
                      :aria-pressed="actionDefaultTarget === 'tab'"
                      data-testid="extension-default-open-tab"
                      @click="updateActionDefaultTarget('tab')"
                    >
                      {{ t('workspace.extensionSurfaceFullTab') }}
                    </button>
                  </div>
                </div>
                <NButton size="small" secondary block data-testid="sp-settings-open-full" @click="openInFullTab()">
                  {{ t('workspace.sidepanel.openModelSetup') }} ↗
                </NButton>
              </div>
            </NPopover>

            <NButton
              secondary
              size="tiny"
              class="sp-fulltab-btn"
              :title="t('workspace.openInFullTab')"
              :aria-label="t('workspace.openInFullTab')"
              data-testid="sp-open-full-tab"
              @click="openInFullTab()"
            >
              <span>{{ t('workspace.sidepanel.fullTabShort') }}</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M7 17L17 7" />
                <path d="M7 7h10v10" />
              </svg>
            </NButton>
          </div>
        </header>

        <div v-if="!isReady" class="sp-loading">
          <NSpin size="medium" />
          <NText depth="3">{{ t('log.info.initializing') }}</NText>
        </div>

        <main v-else-if="services" class="sp-body">
          <div v-if="showOnboardingBanner" class="sp-onboarding-wrap">
            <div class="sp-onboarding" role="region" data-testid="sp-onboarding-banner">
              <div class="sp-onboarding__head">
                <span class="sp-onboarding__text">{{ t('workspace.sidepanel.onboardingText') }}</span>
                <button
                  type="button"
                  class="sp-onboarding__close"
                  :title="t('workspace.sidepanel.onboardingDismiss')"
                  :aria-label="t('workspace.sidepanel.onboardingDismiss')"
                  data-testid="sp-onboarding-dismiss"
                  @click="dismissOnboarding"
                >
                  ×
                </button>
              </div>
              <div class="sp-onboarding__actions">
                <NButton
                  size="tiny"
                  type="primary"
                  secondary
                  data-testid="sp-onboarding-open-full"
                  @click="openFullTabFromOnboarding"
                >
                  {{ t('workspace.sidepanel.onboardingOpenFull') }} ↗
                </NButton>
                <NButton
                  v-if="actionDefaultTarget"
                  size="tiny"
                  quaternary
                  data-testid="sp-onboarding-switch-tab"
                  @click="switchDefaultToFullTabFromOnboarding"
                >
                  {{ t('workspace.sidepanel.onboardingSwitchDefault') }}
                </NButton>
              </div>
            </div>
          </div>

          <div v-if="saveFailure || pendingSelection" class="sp-banners">
            <WorkspaceStatusBanners
              :save-failure="saveFailure"
              :is-saving="sessionManager.isSaving"
              :pending-selection="pendingSelection"
              @retry-save="sessionManager.flushSubModeSession"
              @copy-conflict-draft="copyConflictDraft"
              @reload-conflict-session="reloadConflictSession"
              @replace-selection="replaceWithPendingSelection"
              @append-selection="appendPendingSelection"
              @dismiss-selection="pendingSelection = null"
            />
          </div>

          <SidePanelOptimizeView
            v-show="activeTab === 'optimize'"
            ref="optimizeViewRef"
            :services="services"
            v-model:mode="optimizeMode"
            @save-favorite="handleSaveFromOptimize"
            @open-full-tab="openInFullTab()"
          />

          <SidePanelFavoritesView
            v-show="activeTab === 'favorites'"
            ref="favoritesViewRef"
            :services="services"
            @send-to-optimize="handleSendFromFavorite"
          />
        </main>
      </div>
    </ToastUI>
    <NGlobalStyle />
  </NConfigProvider>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, provide, ref, watch } from 'vue'
import {
  consumePendingExtensionAction,
  deriveFavoriteTitleFromSelection,
  dispatchFavoriteUpdatedEvent,
  initializeI18nWithStorage,
  isChromeExtensionRuntime,
  LanguageSwitchDropdown,
  NButton,
  NConfigProvider,
  NGlobalStyle,
  NPopover,
  NSpin,
  NText,
  openExtensionFullTab,
  readExtensionActionDefaultTarget,
  readSidePanelOnboardingDismissed,
  setI18nServices,
  setPiniaServices,
  subscribeCrossWindowSync,
  subscribeExtensionActionDefaultTarget,
  subscribePendingExtensionActions,
  ThemeToggleUI,
  ToastUI,
  useAppInitializer,
  useBasicSystemSession,
  useBasicUserSession,
  useGlobalSettings,
  useI18n,
  useImageText2ImageSession,
  useNaiveTheme,
  useSessionManager,
  useToast,
  useVideoCreateSession,
  WorkspaceStatusBanners,
  writeExtensionActionDefaultTarget,
  writeSidePanelOnboardingDismissed,
  type ExtensionActionDefaultTarget,
  type PendingExtensionAction,
} from '@prompt-optimizer/ui'
import SidePanelOptimizeView from './SidePanelOptimizeView.vue'
import SidePanelFavoritesView from './SidePanelFavoritesView.vue'
import {
  isSidePanelSessionKey,
  SIDEPANEL_MODE_TO_FULL_TAB_PATH,
  SIDEPANEL_MODE_TO_SESSION_KEY,
  type SidePanelOptimizeMode,
  type SidePanelSessionKey,
} from './types'

const { t } = useI18n()
const toast = useToast()
const { naiveTheme, themeOverrides, initTheme } = useNaiveTheme()
initTheme()

const { services, isInitializing } = useAppInitializer()
provide('services', services)

const sessionManager = useSessionManager()
const basicUserSession = useBasicUserSession()
const basicSystemSession = useBasicSystemSession()
const imageText2ImageSession = useImageText2ImageSession()
const videoCreateSession = useVideoCreateSession()
const globalSettings = useGlobalSettings()

const activeTab = ref<'optimize' | 'favorites'>('optimize')
const optimizeMode = ref<SidePanelOptimizeMode>('user')
const hasHydrated = ref(false)
const actionDefaultTarget = ref<ExtensionActionDefaultTarget | null>(null)
const onboardingDismissed = ref(true)
const pendingSelection = ref<PendingExtensionAction | null>(null)
const pendingTargetMode = ref<SidePanelOptimizeMode>('user')
const optimizeViewRef = ref<InstanceType<typeof SidePanelOptimizeView> | null>(null)
const favoritesViewRef = ref<InstanceType<typeof SidePanelFavoritesView> | null>(null)

const consumedActionIds = new Set<string>()
let queuedAction: PendingExtensionAction | null = null
let stopPending: (() => void) | undefined
let stopTarget: (() => void) | undefined
let stopSync: (() => void) | undefined

const isReady = computed(() => Boolean(services.value && !isInitializing.value && hasHydrated.value))

const showOnboardingBanner = computed(() =>
  !onboardingDismissed.value && actionDefaultTarget.value !== 'tab',
)

const activeSessionKey = computed<SidePanelSessionKey>(() => SIDEPANEL_MODE_TO_SESSION_KEY[optimizeMode.value])
const saveFailure = computed(() => {
  const active = sessionManager.saveFailures.get(activeSessionKey.value)
  return active ? ([activeSessionKey.value, active] as const) : undefined
})

const getPromptByMode = (mode: SidePanelOptimizeMode): string => {
  if (mode === 'system') return basicSystemSession.prompt || ''
  if (mode === 'text2image') return imageText2ImageSession.originalPrompt || ''
  if (mode === 'video') return videoCreateSession.state.originalPrompt || ''
  return basicUserSession.prompt || ''
}

const setPromptByMode = (mode: SidePanelOptimizeMode, value: string) => {
  if (mode === 'system') {
    basicSystemSession.updatePrompt(value)
  } else if (mode === 'text2image') {
    imageText2ImageSession.updatePrompt(value)
  } else if (mode === 'video') {
    videoCreateSession.state.originalPrompt = value
  } else {
    basicUserSession.updatePrompt(value)
  }
}

const applyPendingAction = async (action: PendingExtensionAction) => {
  if (consumedActionIds.has(action.id)) return
  consumedActionIds.add(action.id)

  if (action.type === 'save-favorite') {
    activeTab.value = 'favorites'
    await nextTick()
    favoritesViewRef.value?.openCreateForm({
      content: action.text,
      title: deriveFavoriteTitleFromSelection(action.text, 30),
      mode: 'user',
    })
    return
  }

  // Right-click "Optimize selected text" explicitly enters User Prompt mode for predictability.
  activeTab.value = 'optimize'
  optimizeMode.value = 'user'
  pendingTargetMode.value = 'user'
  await nextTick()

  const existing = getPromptByMode('user').trim()
  if (!existing) {
    setPromptByMode('user', action.text)
    void optimizeViewRef.value?.persistActiveSession()
    toast.success(t('workspace.selectionInserted'))
    return
  }

  pendingSelection.value = action
}

const enqueueOrApply = (action: PendingExtensionAction | null) => {
  if (!action) return
  if (!isReady.value) {
    queuedAction = action
    return
  }
  void applyPendingAction(action)
}

const replaceWithPendingSelection = () => {
  const action = pendingSelection.value
  if (!action) return
  const targetMode = pendingTargetMode.value
  optimizeMode.value = targetMode
  setPromptByMode(targetMode, action.text)
  pendingSelection.value = null
  void optimizeViewRef.value?.persistActiveSession()
  toast.success(t('workspace.selectionInserted'))
}

const appendPendingSelection = () => {
  const action = pendingSelection.value
  if (!action) return
  const targetMode = pendingTargetMode.value
  optimizeMode.value = targetMode
  const current = getPromptByMode(targetMode)
  const sep = current.trim().length > 0 ? '\n\n' : ''
  setPromptByMode(targetMode, `${current}${sep}${action.text}`)
  pendingSelection.value = null
  void optimizeViewRef.value?.persistActiveSession()
  toast.success(t('workspace.selectionInserted'))
}

const handleSaveFromOptimize = async (payload: { content: string; mode: SidePanelOptimizeMode }) => {
  activeTab.value = 'favorites'
  await nextTick()
  favoritesViewRef.value?.openCreateForm({
    content: payload.content,
    title: deriveFavoriteTitleFromSelection(payload.content, 30),
    mode: payload.mode,
  })
}

const handleSendFromFavorite = (payload: { content: string; mode: SidePanelOptimizeMode }) => {
  activeTab.value = 'optimize'
  optimizeMode.value = payload.mode
  pendingTargetMode.value = payload.mode
  if (!getPromptByMode(payload.mode).trim()) {
    setPromptByMode(payload.mode, payload.content)
    void optimizeViewRef.value?.persistActiveSession()
    toast.success(t('workspace.selectionInserted'))
    return
  }
  pendingSelection.value = {
    id: `fav-${Date.now()}`,
    type: 'optimize',
    text: payload.content,
    createdAt: Date.now(),
  }
}

const updateActionDefaultTarget = async (target: ExtensionActionDefaultTarget) => {
  const prev = actionDefaultTarget.value
  actionDefaultTarget.value = target
  if (!(await writeExtensionActionDefaultTarget(target))) {
    actionDefaultTarget.value = prev
    return false
  }
  return true
}

const dismissOnboarding = async () => {
  onboardingDismissed.value = true
  await writeSidePanelOnboardingDismissed(true)
}

const openFullTabFromOnboarding = async () => {
  await dismissOnboarding()
  await openInFullTab()
}

const switchDefaultToFullTabFromOnboarding = async () => {
  const saved = await updateActionDefaultTarget('tab')
  await dismissOnboarding()
  if (saved) {
    toast.success(t('workspace.sidepanel.onboardingSwitchedToTab'))
  }
}

const openInFullTab = async () => {
  await optimizeViewRef.value?.persistActiveSession()
  const hashPath = activeTab.value === 'favorites'
    ? '/favorites'
    : SIDEPANEL_MODE_TO_FULL_TAB_PATH[optimizeMode.value]
  await openExtensionFullTab(hashPath, { closeSidePanel: true })
}

const copyConflictDraft = async (key: string) => {
  if (!isSidePanelSessionKey(key)) return
  const draft = sessionManager.getSessionDraftText(key)
  try {
    await navigator.clipboard.writeText(draft)
    toast.success(t('workspace.conflictDraftCopied'))
  } catch {
    toast.error(t('favorites.manager.actions.copyFailed'))
  }
}

const reloadConflictSession = async (key: string) => {
  if (!isSidePanelSessionKey(key)) return
  if (await sessionManager.reloadConflictedSession(key)) {
    toast.success(t('workspace.conflictReloaded'))
  }
}

watch(
  services,
  async (readyServices) => {
    if (!readyServices || hasHydrated.value) return
    setI18nServices(readyServices)
    setPiniaServices(readyServices)
    await globalSettings.restoreGlobalSettings()
    await initializeI18nWithStorage()
    sessionManager.injectSubModeReaders({
      getFunctionMode: () => {
        if (optimizeMode.value === 'text2image') return 'image'
        if (optimizeMode.value === 'video') return 'video'
        return 'basic'
      },
      getBasicSubMode: () => (optimizeMode.value === 'system' ? 'system' : 'user'),
      getProSubMode: () => 'variable',
      getImageSubMode: () => 'text2image',
      getVideoSubMode: () => 'create',
    })
    await sessionManager.restoreAllSessions()
    hasHydrated.value = true
  },
  { immediate: true },
)

const pendingSyncKeys = new Set<SidePanelSessionKey>()

const flushPendingSyncKeys = () => {
  if (!isReady.value || pendingSyncKeys.size === 0) return
  const keys = Array.from(pendingSyncKeys)
  pendingSyncKeys.clear()
  for (const key of keys) {
    void sessionManager.syncSubModeSessionFromOtherWindow(key, false)
  }
}

watch(isReady, async (ready) => {
  if (!ready) return
  flushPendingSyncKeys()
  if (queuedAction) {
    const next = queuedAction
    queuedAction = null
    await applyPendingAction(next)
    return
  }
  const pending = await consumePendingExtensionAction()
  if (pending) await applyPendingAction(pending)
}, { immediate: true })

onMounted(async () => {
  // Subscribe synchronously before awaiting storage reads so broadcasts arriving
  // right after initial render are never missed.
  stopPending = subscribePendingExtensionActions((action) => enqueueOrApply(action))
  stopSync = subscribeCrossWindowSync((message) => {
    if (message.type === 'session-saved' && isSidePanelSessionKey(message.key)) {
      if (!isReady.value) {
        pendingSyncKeys.add(message.key)
        return
      }
      void sessionManager.syncSubModeSessionFromOtherWindow(message.key, false)
    } else if (message.type === 'favorites-updated') {
      dispatchFavoriteUpdatedEvent(message.favoriteId || 'sync', { localOnly: true })
    } else if (message.type === 'models-updated') {
      void optimizeViewRef.value?.refreshModels()
    } else if (message.type === 'templates-updated') {
      void optimizeViewRef.value?.refreshTemplates()
    }
  })
  onboardingDismissed.value = await readSidePanelOnboardingDismissed()
  if (isChromeExtensionRuntime()) {
    actionDefaultTarget.value = await readExtensionActionDefaultTarget()
    stopTarget = subscribeExtensionActionDefaultTarget((target) => {
      actionDefaultTarget.value = target
    })
  }
})

onBeforeUnmount(() => {
  stopPending?.()
  stopTarget?.()
  stopSync?.()
})
</script>

<style scoped>
.sp-shell {
  display: flex;
  flex-direction: column;
  width: 100vw;
  height: 100vh;
  background: var(--ui-surface);
  color: var(--ui-text-1);
  font-family: var(--ui-font-sans);
  overflow: hidden;
}

.sp-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 44px;
  padding: 0 10px 0 12px;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-surface);
  flex-shrink: 0;
}

.sp-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.sp-tab {
  position: relative;
  border: 0;
  background: transparent;
  color: var(--ui-text-2);
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  padding: 6px 10px;
  border-radius: 7px;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
}

.sp-tab:hover {
  background: var(--ui-surface-subtle);
  color: var(--ui-text-1);
}

.sp-tab[aria-selected="true"] {
  background: var(--ui-accent-soft);
  color: var(--ui-accent);
  font-weight: 650;
}

.sp-header-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.sp-icon-btn {
  width: 28px;
  height: 28px;
  padding: 0;
  border-radius: 6px;
}

.sp-fulltab-btn {
  height: 26px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 500;
}

.sp-fulltab-btn :deep(.n-button__content) {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.sp-loading {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
}

.sp-body {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.sp-onboarding-wrap {
  padding: 8px 12px 0;
  flex-shrink: 0;
}

.sp-onboarding {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 10px;
  border-radius: 9px;
  background: var(--ui-accent-soft);
  border: 1px solid var(--ui-accent-border);
}

.sp-onboarding__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.sp-onboarding__text {
  font-size: 12px;
  line-height: 1.45;
  color: var(--ui-text-1);
}

.sp-onboarding__close {
  border: 0;
  background: transparent;
  color: var(--ui-text-3);
  font-size: 16px;
  line-height: 1;
  padding: 0 2px;
  cursor: pointer;
  flex-shrink: 0;
}

.sp-onboarding__close:hover {
  color: var(--ui-text-1);
}

.sp-onboarding__actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.sp-banners {
  padding: 8px 12px 0;
  flex-shrink: 0;
}

.sp-settings-popover {
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 210px;
  font-size: 12px;
}

.sp-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--ui-text-2);
}

.sp-settings-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-top: 8px;
  border-top: 1px solid var(--ui-border);
}

.sp-settings-label {
  color: var(--ui-text-2);
}

.sp-settings-toggle {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 3px;
  padding: 2px;
  border-radius: 6px;
  background: var(--ui-surface-subtle);
  border: 1px solid var(--ui-border);
}

.sp-settings-option {
  border: 0;
  background: transparent;
  color: var(--ui-text-2);
  font: inherit;
  font-size: 12px;
  padding: 4px 6px;
  border-radius: 4px;
  cursor: pointer;
}

.sp-settings-option[aria-pressed="true"] {
  background: var(--ui-surface);
  color: var(--ui-text-1);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}
</style>
