<template>
  <ToastUI>
    <ManagementModalShell
      :show="show"
      :title="t('modelManager.title')"
      compact-class="model-manager--compact"
      :compact-style="{ width: '90vw', maxWidth: '1200px', maxHeight: '90vh' }"
      compact-content-style="padding: 0; display: flex; flex-direction: column; height: min(75vh, 800px); overflow: hidden;"
      body-padding="none"
      auto-focus
      @update:show="(value) => !value && close()"
    >
      <template #header-extra>
        <DocHelpButton
          v-if="!isCompact"
          topic="models"
          test-id="model-manager-help-button"
          style="margin-right: 8px"
        />
        <NButton v-if="hasDesktopNetwork" :size="isCompact ? 'medium' : 'small'" @click="showNetworkSettings = true" style="margin-right: 12px" data-testid="network-settings-open">
          {{ t('networkSettings.title') }}
        </NButton>
        <NTooltip v-if="activeTab === 'text' && showSubscriptionShortcut" trigger="manual" :show="shortcutHint">
          <template #trigger>
            <NButton quaternary circle class="subscription-shortcut" :aria-label="t('chatgptSubscription.connect')"
              data-testid="chatgpt-subscription-shortcut" @mouseenter="shortcutHint = true" @mouseleave="shortcutHint = false"
              @focus="shortcutHint = true" @blur="shortcutHint = false" @click="textManagerRef?.openSubscription()">
              <span class="subscription-shortcut-logo"><img :src="chatgptLogo" width="17" height="17" alt="" /></span>
            </NButton>
          </template>
          {{ t('chatgptSubscription.connect') }}
        </NTooltip>
        <NButton
          v-if="activeTab === 'text'"
          type="primary"
          :size="isCompact ? 'medium' : 'small'"
          :ghost="isCompact"
          @click="openAddForActiveTab"
        >
          <template #icon>
            <UiFilePlus2 />
          </template>
          {{ isCompact ? t('common.add') : t('modelManager.addModel') }}
        </NButton>
        <NButton
          v-else-if="activeTab === 'image'"
          type="primary"
          :size="isCompact ? 'medium' : 'small'"
          :ghost="isCompact"
          @click="handleAddImageModel"
        >
          <template #icon>
            <UiFilePlus2 />
          </template>
          {{ isCompact ? t('common.add') : t('modelManager.addImageModel') }}
        </NButton>
        <NButton
          v-else-if="activeTab === 'video'"
          type="primary"
          :size="isCompact ? 'medium' : 'small'"
          :ghost="isCompact"
          data-testid="add-video-model"
          @click="videoListRef?.openAdd()"
        >
          <template #icon><UiFilePlus2 /></template>
          {{ isCompact ? t('common.add') : t('video.addModel') }}
        </NButton>
      </template>

      <div class="model-manager-content" data-testid="model-manager-dialog">
        <NTabs
          v-model:value="activeTab"
          data-testid="model-manager-tabs"
          type="segment"
          size="small"
          animated
          class="model-manager-tabs"
          :class="{ 'model-manager-tabs--desktop': !isCompact }"
        >
          <NTabPane
            v-for="tab in modelTabs"
            :key="tab.name"
            :name="tab.name"
            :tab="t(isCompact && tab.compactLabel ? tab.compactLabel : tab.label)"
            :tab-props="{ 'aria-label': t(tab.label) }"
          />
        </NTabs>

        <div class="model-manager-panel">
          <NCard
            embedded
            size="small"
            :bordered="false"
            class="model-manager-shell"
            :class="{ 'model-manager-shell--desktop': !isCompact }"
            :content-style="{ padding: isCompact ? '0' : 'var(--ui-space-4)', display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: '0' }"
          >
            <div ref="scrollAreaRef" class="model-manager-scroll-area">
              <TextModelManager
                v-show="activeTab === 'text'"
                :active="show && activeTab === 'text'"
                ref="textManagerRef"
                @models-updated="handleTextModelsUpdated"
                @subscription-availability="showSubscriptionShortcut = !$event"
              />
              <ImageModelManager
                v-show="activeTab === 'image'"
                ref="imageListRef"
                @edit="handleEditImageModel"
                @clone="handleCloneImageModel"
                @add="handleAddImageModel"
              />
              <VideoModelPanel v-if="activeTab === 'video'" ref="videoListRef" />
              <FunctionModelManager
                v-show="activeTab === 'function'"
                ref="functionManagerRef"
              />
            </div>
          </NCard>
        </div>
      </div>
      <ModelNetworkStatus />
    </ManagementModalShell>

    <ImageModelEditModal
      :show="showImageModelEdit"
      :config-id="editingImageModelId"
      :initial-config="draftImageModelConfig"
      @update:show="updateImageEditModalVisibility"
      @saved="handleImageModelSaved"
    />
    <NetworkSettingsModal v-if="hasDesktopNetwork" v-model:show="showNetworkSettings" />
  </ToastUI>
</template>

<script setup lang="ts">
import chatgptLogo from '../assets/chatgpt-logo-white.svg'
import { FilePlus2 as UiFilePlus2 } from '@lucide/vue'
import ManagementModalShell from "./common/ManagementModalShell.vue"
import DocHelpButton from "./common/DocHelpButton.vue"
import { inject, nextTick, onMounted, onUnmounted, provide, ref, watch, type Ref } from 'vue'

import { useI18n } from 'vue-i18n'
import { NButton, NCard, NTooltip, NTabs, NTabPane } from 'naive-ui'
import type { ImageModelConfig } from '@prompt-optimizer/core'
import ImageModelEditModal from './ImageModelEditModal.vue'
import VideoModelPanel from './video-mode/VideoModelPanel.vue'
import { isVideoExtension } from '../stores/session/useVideoCreateSession'
import ImageModelManager from './ImageModelManager.vue'
import TextModelManager from './TextModelManager.vue'
import FunctionModelManager from './FunctionModelManager.vue'
import ToastUI from './Toast.vue'
import NetworkSettingsModal from './NetworkSettingsModal.vue'
import ModelNetworkStatus from './ModelNetworkStatus.vue'
import type { AppServices } from '../types/services'
import { useWorkspaceLayout } from '../composables/ui/useWorkspaceLayout'

defineProps({
  show: {
    type: Boolean,
    default: false
  }
})

const emit = defineEmits(['modelsUpdated', 'close', 'select', 'update:show'])

const { t } = useI18n()
const { isCompact } = useWorkspaceLayout()

const extension = isVideoExtension()
const modelTabs = [
  { name: 'text', label: 'modelManager.textModels' },
  { name: 'image', label: 'modelManager.imageModels' },
  { name: 'video', label: 'modelManager.videoConnections' },
  { name: 'function', label: 'modelManager.functionModels', compactLabel: 'modelManager.functions' },
].filter(tab => tab.name !== 'video' || !extension)
const activeTab = ref<'text' | 'image' | 'video' | 'function'>('text')
const scrollAreaRef = ref<HTMLElement | null>(null)
const compactScrollTop = { text: 0, image: 0, video: 0, function: 0 }
watch(activeTab, async (tab, previous) => {
  if (!isCompact.value) return
  compactScrollTop[previous] = scrollAreaRef.value?.scrollTop ?? 0
  await nextTick()
  if (isCompact.value && activeTab.value === tab && scrollAreaRef.value) {
    scrollAreaRef.value.scrollTop = compactScrollTop[tab]
  }
}, { flush: 'pre' })
const showSubscriptionShortcut = ref(false)
const shortcutHint = ref(false)
const hasDesktopNetwork = typeof window !== 'undefined' && !!window.electronAPI?.network
const showNetworkSettings = ref(false)
const textManagerRef = ref<InstanceType<typeof TextModelManager> | null>(null)
const openTextModel = async (id: string) => {
  activeTab.value = 'text'
  await nextTick()
  await textManagerRef.value?.openEditModal(id)
}
const openImageModel = async (id: string) => {
  activeTab.value = 'image'
  await nextTick()
  handleEditImageModel(id)
}
const videoListRef = ref<InstanceType<typeof VideoModelPanel> | null>(null)
const openVideoModel = async (id: string) => {
  activeTab.value = 'video'
  await nextTick()
  await videoListRef.value?.openEdit(id)
}
const openAddConnection = async (tab: 'text' | 'image' | 'video') => {
  activeTab.value = tab
  await nextTick()
  if (tab === 'video') return videoListRef.value?.openAdd()
  return openAddForActiveTab()
}
defineExpose({ openTextModel, openImageModel, openVideoModel, openAddConnection })
const imageListRef = ref<InstanceType<typeof ImageModelManager> | null>(null)
const functionManagerRef = ref<InstanceType<typeof FunctionModelManager> | null>(null)
const showImageModelEdit = ref(false)
const editingImageModelId = ref<string | undefined>(undefined)
const draftImageModelConfig = ref<ImageModelConfig | undefined>(undefined)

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

const openAddForActiveTab = () => {
  if (activeTab.value === 'text') {
    textManagerRef.value?.openAddModal()
  } else if (activeTab.value === 'image') {
    handleAddImageModel()
  }
}

const handleTextModelsUpdated = async (id?: string) => {
  emit('modelsUpdated', id)
  await functionManagerRef.value?.refresh?.()
}

const handleAddImageModel = () => {
  editingImageModelId.value = undefined
  draftImageModelConfig.value = undefined
  showImageModelEdit.value = true
}

const handleEditImageModel = (configId: string) => {
  editingImageModelId.value = configId
  draftImageModelConfig.value = undefined
  showImageModelEdit.value = true
}

const handleCloneImageModel = (draft: ImageModelConfig) => {
  editingImageModelId.value = undefined
  draftImageModelConfig.value = draft
  showImageModelEdit.value = true
}

const updateImageEditModalVisibility = (value: boolean) => {
  showImageModelEdit.value = value
  if (!value) {
    editingImageModelId.value = undefined
    draftImageModelConfig.value = undefined
  }
}

const handleImageModelSaved = () => {
  showImageModelEdit.value = false
  editingImageModelId.value = undefined
  draftImageModelConfig.value = undefined
  try {
    imageListRef.value?.refresh?.()
  } catch {
      // 静默处理错误
    }
}

if (typeof window !== 'undefined') {
  const networkHandler = () => { if (hasDesktopNetwork) showNetworkSettings.value = true }
  onMounted(() => window.addEventListener('model-network:open-settings', networkHandler))
  onUnmounted(() => window.removeEventListener('model-network:open-settings', networkHandler))
  const tabHandler = (e: Event) => {
    try {
      const tab = (e as CustomEvent).detail
      if (tab === 'text' || tab === 'image' || (tab === 'video' && !extension) || tab === 'function') activeTab.value = tab
    } catch {
      // 静默处理错误
    }
  }
  onMounted(() => window.addEventListener('model-manager:set-tab', tabHandler))
  onUnmounted(() => window.removeEventListener('model-manager:set-tab', tabHandler))
}
</script>

<style scoped>
.subscription-shortcut { margin-inline-end: 6px; }
.subscription-shortcut-logo { display: grid; place-items: center; background: #171717; border-radius: 50%; height: 27px; width: 27px; }
.model-manager-content {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 0;
  overflow: hidden;
}

.model-manager-tabs {
  flex: 0 0 auto;
}

.model-manager-content :deep(.model-manager-tabs--desktop) {
  align-self: flex-start;
  width: max-content;
  max-width: 100%;
  margin: var(--ui-space-2) 0 0 var(--ui-space-4);
}

.model-manager-content :deep(.model-manager-tabs--desktop .n-tabs-tab) {
  padding-inline: var(--ui-space-4);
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
  min-height: 0;
  overflow: hidden;
  border-radius: var(--ui-radius-lg);
}

.model-manager-shell.model-manager-shell--desktop {
  background: var(--ui-surface-subtle);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-lg);
  box-shadow: none;
}

.model-manager-shell :deep(.n-card__content) {
  min-height: 0;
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

.model-manager--compact .model-manager-content { gap: 8px; }
.model-manager--compact .model-manager-shell { border-radius: 0; background: transparent; }
.model-manager--compact .model-manager-scroll-area { padding: 0; overscroll-behavior: contain; }

.modal-enter-active,
.modal-leave-active {
  transition: all 0.3s ease;
}

.modal-enter-from,
.modal-leave-to {
  opacity: 0;
  transform: scale(0.95);
}
</style>
