<template>
  <ToastUI>
    <ManagementModalShell
      :show="show"
      compact-class="model-manager--compact"
      :compact-style="{ width: '92vw', maxWidth: '1200px', maxHeight: '90vh' }"
      compact-content-style="padding: 0; display: flex; flex-direction: column; height: min(78vh, 820px); overflow: hidden;"
      body-padding="none"
      auto-focus
      @update:show="(value) => !value && requestClose()"
    >
      <template #header>
        <div class="model-manager-header-bar">
          <span class="model-manager-header-title">{{ t('modelManager.title') }}</span>
          <NTabs
            v-if="!isCompact"
            v-model:value="activeTab"
            data-testid="model-manager-tabs"
            type="segment"
            size="small"
            animated
            class="model-manager-tabs model-manager-tabs--header"
          >
            <NTabPane
              v-for="tab in modelTabs"
              :key="tab.name"
              :name="tab.name"
              :tab="t(tab.label)"
              :tab-props="{ 'aria-label': t(tab.label) }"
            />
          </NTabs>
        </div>
      </template>

      <template #header-extra>
        <DocHelpButton
          v-if="!isCompact"
          topic="models"
          test-id="model-manager-help-button"
          style="margin-right: 8px"
        />
        <NButton
          v-if="hasDesktopSubscription && !subscriptionConnected && activeTab === 'providers'"
          :size="isCompact ? 'medium' : 'small'"
          style="margin-right: 8px"
          data-testid="chatgpt-subscription-connect"
          @click="workbenchRef?.openSubscription()"
        >
          {{ t('chatgptSubscription.connect') }}
        </NButton>
        <NButton
          v-if="hasDesktopNetwork"
          :size="isCompact ? 'medium' : 'small'"
          style="margin-right: 10px"
          data-testid="network-settings-open"
          @click="showNetworkSettings = true"
        >
          {{ t('networkSettings.title') }}
        </NButton>
        <NButton
          v-if="activeTab === 'providers'"
          type="primary"
          :size="isCompact ? 'medium' : 'small'"
          :ghost="isCompact"
          data-testid="add-provider-connection"
          @click="workbenchRef?.openAdd()"
        >
          <template #icon>
            <UiFilePlus2 />
          </template>
          {{ isCompact ? t('common.add') : t('modelManager.providerModels.addConnection') }}
        </NButton>
      </template>

      <div class="model-manager-content" data-testid="model-manager-dialog">
        <div v-if="isCompact" class="model-manager-tabbar">
          <NTabs
            v-model:value="activeTab"
            data-testid="model-manager-tabs"
            type="segment"
            size="small"
            animated
            class="model-manager-tabs"
          >
            <NTabPane
              v-for="tab in modelTabs"
              :key="tab.name"
              :name="tab.name"
              :tab="t(tab.compactLabel ? tab.compactLabel : tab.label)"
              :tab-props="{ 'aria-label': t(tab.label) }"
            />
          </NTabs>
        </div>

        <div class="model-manager-panel">
          <div
            class="model-manager-shell"
            :class="{
              'model-manager-shell--desktop': !isCompact,
              'model-manager-shell--function': activeTab === 'function',
            }"
          >
            <ProviderConnectionsWorkbench
              v-show="activeTab === 'providers'"
              ref="workbenchRef"
              :active="show && activeTab === 'providers'"
              @models-updated="handleModelsUpdated"
              @subscription-availability="(val) => { subscriptionConnected = val }"
            />
            <div v-show="activeTab === 'function'" class="model-manager-scroll-area">
              <FunctionModelManager ref="functionManagerRef" />
            </div>
          </div>
        </div>
      </div>
      <ModelNetworkStatus />
    </ManagementModalShell>

    <NetworkSettingsModal v-if="hasDesktopNetwork" v-model:show="showNetworkSettings" />
  </ToastUI>
</template>

<script setup lang="ts">
import { FilePlus2 as UiFilePlus2 } from '@lucide/vue'
import { inject, nextTick, onMounted, onUnmounted, provide, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NTabs, NTabPane } from 'naive-ui'
import ManagementModalShell from './common/ManagementModalShell.vue'
import DocHelpButton from './common/DocHelpButton.vue'
import ProviderConnectionsWorkbench from './provider-models/ProviderConnectionsWorkbench.vue'
import FunctionModelManager from './FunctionModelManager.vue'
import ToastUI from './Toast.vue'
import NetworkSettingsModal from './NetworkSettingsModal.vue'
import ModelNetworkStatus from './ModelNetworkStatus.vue'
import type { AppServices } from '../types/services'
import { useWorkspaceLayout } from '../composables/ui/useWorkspaceLayout'

defineProps({
  show: {
    type: Boolean,
    default: false,
  },
})

const emit = defineEmits(['modelsUpdated', 'close', 'select', 'update:show'])

const { t } = useI18n()
const { isCompact } = useWorkspaceLayout()

const modelTabs: ReadonlyArray<{
  name: 'providers' | 'function'
  label: string
  compactLabel?: string
}> = [
  { name: 'providers', label: 'modelManager.providerConnections' },
  { name: 'function', label: 'modelManager.functionModels', compactLabel: 'modelManager.functions' },
]

const activeTab = ref<'providers' | 'function'>('providers')
const hasDesktopNetwork = typeof window !== 'undefined' && !!window.electronAPI?.network
const hasDesktopSubscription = typeof window !== 'undefined' && !!window.electronAPI?.chatgptSubscription
const subscriptionConnected = ref(false)
const showNetworkSettings = ref(false)
const workbenchRef = ref<InstanceType<typeof ProviderConnectionsWorkbench> | null>(null)
const functionManagerRef = ref<InstanceType<typeof FunctionModelManager> | null>(null)

const openTextModel = async (id: string) => {
  activeTab.value = 'providers'
  await nextTick()
  await workbenchRef.value?.openByLegacyId('text', id)
}

const openImageModel = async (id: string) => {
  activeTab.value = 'providers'
  await nextTick()
  await workbenchRef.value?.openByLegacyId('image', id)
}

const openVideoModel = async (id: string) => {
  activeTab.value = 'providers'
  await nextTick()
  await workbenchRef.value?.openByLegacyId('video', id)
}

const openAddConnection = async (tab: 'text' | 'image' | 'video' = 'text') => {
  activeTab.value = 'providers'
  await nextTick()
  workbenchRef.value?.openAdd(tab)
}

defineExpose({ openTextModel, openImageModel, openVideoModel, openAddConnection })

const services = inject<Ref<AppServices | null>>('services')
if (!services?.value) {
  throw new Error('Services not provided!')
}

provide('imageModelManager', services.value.imageModelManager)
provide('imageRegistry', services.value.imageAdapterRegistry)
provide('imageService', services.value.imageService)

const close = () => {
  showNetworkSettings.value = false
  emit('update:show', false)
  emit('close')
}

const requestClose = async () => {
  if (workbenchRef.value?.confirmDiscardIfDirty) {
    const ok = await workbenchRef.value.confirmDiscardIfDirty()
    if (!ok) return
  }
  close()
}

const handleModelsUpdated = async (id?: string) => {
  emit('modelsUpdated', id)
  await functionManagerRef.value?.refresh?.()
}

if (typeof window !== 'undefined') {
  const networkHandler = () => { if (hasDesktopNetwork) showNetworkSettings.value = true }
  onMounted(() => window.addEventListener('model-network:open-settings', networkHandler))
  onUnmounted(() => window.removeEventListener('model-network:open-settings', networkHandler))
  const tabHandler = (e: Event) => {
    try {
      const tab = (e as CustomEvent).detail
      if (tab === 'function') {
        activeTab.value = 'function'
      } else if (tab === 'providers' || tab === 'text' || tab === 'image' || tab === 'video') {
        activeTab.value = 'providers'
      }
    } catch {
      // ignore malformed event
    }
  }
  onMounted(() => window.addEventListener('model-manager:set-tab', tabHandler))
  onUnmounted(() => window.removeEventListener('model-manager:set-tab', tabHandler))
}
</script>

<style scoped>
.model-manager-header-bar {
  display: flex;
  align-items: center;
  gap: 16px;
  min-width: 0;
}

.model-manager-header-title {
  font-size: 16px;
  font-weight: 600;
  color: var(--ui-text-1);
  white-space: nowrap;
}

.model-manager-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.model-manager-tabbar {
  flex: 0 0 auto;
}

.model-manager-tabs {
  flex: 0 0 auto;
}

.model-manager-header-bar :deep(.model-manager-tabs--header) {
  width: max-content;
  max-width: 100%;
}

.model-manager-header-bar :deep(.model-manager-tabs--header .n-tabs-tab) {
  padding-inline: 12px;
  padding-block: 3px;
  font-size: 12px;
}

.model-manager-header-bar :deep(.model-manager-tabs--header .n-tabs-nav) {
  margin-bottom: 0;
}

.model-manager-header-bar :deep(.model-manager-tabs--header .n-tabs-nav-scroll-wrapper) {
  padding: 2px;
}

.model-manager-header-bar :deep(.model-manager-tabs--header .n-tabs-content) {
  display: none;
}

.model-manager-tabs :deep(.n-tabs-nav) {
  margin-bottom: 0;
}

.model-manager-tabs :deep(.n-tabs-nav-scroll-wrapper) {
  padding: 2px;
}

.model-manager-tabs :deep(.n-tabs-content) {
  display: none;
}

.model-manager-panel {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
}

.model-manager-shell {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
  overflow: hidden;
  background: var(--ui-surface);
}

.model-manager-shell--function.model-manager-shell--desktop {
  padding: var(--ui-space-4);
}

.model-manager-scroll-area {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding-right: 4px;
}

:global(.workspace-compact .model-manager--compact.adaptive-modal-page > .n-card-header) {
  grid-template-columns: minmax(0, 1fr) auto auto;
  padding: 8px 12px;
  gap: 8px;
}

:global(.workspace-compact .model-manager--compact.adaptive-modal-page > .n-card-header > .n-card-header__extra) {
  grid-row: 1;
  grid-column: 2;
}

:global(.workspace-compact .model-manager--compact.adaptive-modal-page > .n-card-header > .n-base-close) {
  grid-column: 3;
}

:global(.workspace-compact .model-manager--compact.adaptive-modal-page > .n-card-content) {
  padding: 12px !important;
  overflow: hidden;
}

.model-manager--compact .model-manager-content {
  gap: 8px;
}
.model-manager--compact .model-manager-shell {
  border-radius: 0;
  background: transparent;
}
.model-manager--compact .model-manager-scroll-area {
  padding: 0;
  overscroll-behavior: contain;
}
</style>
