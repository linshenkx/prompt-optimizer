<template>
  <ManagementModalShell
    :show="show"
    :title="t('history.title')"
    compact-class="history-manager--compact"
    :compact-style="{ width: '90vw', maxWidth: '1200px', maxHeight: '85vh' }"
    :auto-focus="!isCompact"
    @update:show="(value: boolean) => !value && close()"
  >
    <template v-if="!isCompact" #header-extra>
      <NSpace align="center" :size="12">
        <NInput
          v-model:value="searchQuery"
          :placeholder="t('history.searchPlaceholder')"
          size="small"
          style="width: 200px"
          clearable
        >
          <template #prefix>
            <Search :size="14" />
          </template>
        </NInput>
        <NButton
          v-if="sortedHistory && sortedHistory.length > 0"
          @click="handleClear"
          size="small"
          quaternary
        >
          {{ t('common.clear') }}
        </NButton>
      </NSpace>
    </template>

    <div v-if="isCompact" class="mobile-history" data-testid="mobile-history-list">
      <div class="mobile-history-filters">
        <NInput v-model:value="searchQuery" :placeholder="t('history.searchPlaceholder')" clearable :aria-label="t('common.search')" />
        <NSelect v-model:value="mobileModeFilter" :options="mobileModeOptions" :placeholder="t('workspace.switchMode')" clearable :aria-label="t('workspace.switchMode')" />
      </div>
      <div class="mobile-history-list-actions">
        <NText depth="3">{{ t('history.title') }} · {{ mobileHistory.length }}</NText>
        <NButton v-if="sortedHistory.length" quaternary size="small" @click="handleClear">{{ t('common.clear') }}</NButton>
      </div>
      <article v-for="chain in mobileHistory" :key="chain.chainId" class="mobile-history-row">
        <button class="mobile-history-open" type="button" @click="openMobileChain(chain)">
          <span class="mobile-history-row-meta">
            <strong>{{ getMobileModeLabel(chain) }}</strong>
            <span>{{ t('common.version', { version: chain.currentRecord.version }) }}</span>
          </span>
          <span class="mobile-history-summary">{{ chain.rootRecord.originalPrompt }}</span>
          <time>{{ formatDate(chain.currentRecord.timestamp) }}</time>
        </button>
        <NDropdown trigger="click" :options="[{ key: 'delete', label: t('common.delete') }]" @select="deleteChain(chain.chainId)">
          <NButton quaternary size="small" :aria-label="t('common.actions')"><template #icon><Ellipsis /></template></NButton>
        </NDropdown>
      </article>
      <StudioEmptyState v-if="!mobileHistory.length" :icon="History" :description="t('history.noHistory')" compact />
    </div>
    <div v-else class="desktop-history-body">
      <template v-if="selectedChain">
        <nav class="history-pane history-sidebar" :aria-label="t('history.title')">
          <NScrollbar class="desktop-history-scroll">
            <div class="history-chain-list">
              <div v-for="chain in filteredHistory" :key="chain.chainId" class="history-list-row">
                <button
                  class="history-chain"
                  type="button"
                  :aria-pressed="chain.chainId === selectedChainId"
                  @click="selectedChainId = chain.chainId"
                >
                  <span class="history-chain-meta">
                    <span class="history-mode">
                      {{ getFunctionModeLabel(chain.rootRecord.type) }}
                      <template v-if="chain.rootRecord.type !== 'videoOptimize'"> · {{ getMobileModeLabel(chain) }}</template>
                    </span>
                    <time>{{ formatDate(chain.currentRecord.timestamp) }}</time>
                  </span>
                  <span class="history-excerpt">{{ chain.rootRecord.originalPrompt }}</span>
                  <span class="history-chain-footer">
                    <span class="history-version">{{ t('common.version', { version: chain.versions.length }) }}</span>
                  </span>
                </button>
                <SourceAssetBadge
                  v-if="getChainSource(chain)"
                  class="history-list-source"
                  :source="getChainSource(chain)!"
                />
              </div>
            </div>
          </NScrollbar>
        </nav>

        <section class="history-pane">
          <NScrollbar :key="selectedChain.chainId" class="desktop-history-scroll">
            <div class="history-detail">
              <header class="history-detail-header">
                <NTag size="small" :type="getFunctionModeTagType(selectedChain.rootRecord.type)">
                  {{ getFunctionModeLabel(selectedChain.rootRecord.type) }}
                </NTag>
                <NTag v-if="selectedChain.rootRecord.type !== 'videoOptimize'" size="small" :bordered="false">
                  {{ getMobileModeLabel(selectedChain) }}
                </NTag>
                <SourceAssetBadge v-if="getChainSource(selectedChain)" :source="getChainSource(selectedChain)!" />
                <time>{{ t('common.createdAt') }} {{ formatDate(selectedChain.rootRecord.timestamp) }}</time>
                <NButton size="small" type="error" quaternary @click="deleteChain(selectedChain.chainId)">
                  {{ t('common.delete') }}
                </NButton>
              </header>
              <section class="history-original">
                <h3>{{ t('promptOptimizer.originalPrompt') }}</h3>
                <p class="history-prompt">{{ selectedChain.rootRecord.originalPrompt }}</p>
              </section>
              <article v-for="record in selectedChain.versions.slice().reverse()" :key="record.id" class="history-record">
                <header class="history-record-header">
                  <span class="history-version">{{ t('common.version', { version: record.version }) }}</span>
                  <NTag v-if="record.type === 'iterate'" size="small" type="warning" :bordered="false">
                    {{ t('common.iterate') }}
                  </NTag>
                  <span>{{ record.modelName || record.modelKey }}</span>
                  <time>{{ formatDate(record.timestamp) }}</time>
                  <NButton
                    size="small"
                    :type="record.id === selectedChain.currentRecord.id ? 'primary' : 'default'"
                    secondary
                    @click="reuse(record, selectedChain)"
                  >{{ t('common.use') }}</NButton>
                </header>
                <div class="history-record-content">
                  <template v-if="record.iterationNote">
                    <h3>{{ t('history.iterationNote') }}</h3>
                    <p class="history-prompt">{{ record.iterationNote }}</p>
                  </template>
                  <h3>{{ t('history.optimizedPrompt') }}</h3>
                  <p class="history-prompt">{{ record.optimizedPrompt }}</p>
                </div>
              </article>
            </div>
          </NScrollbar>
        </section>
      </template>
      <StudioEmptyState v-else class="history-empty" :icon="History" :description="t('history.noHistory')" />
    </div>

    <!-- A separate presentation layer keeps the list mounted, including its scroll position. -->
    <NModal
      :show="show && isCompact && !!mobileChain"
      preset="card"
      compact-class="mobile-history-detail"
      :auto-focus="false"
      @update:show="(value: boolean) => !value && (mobileChainId = null)"
    >
      <template #header>
        <NButton text @click="mobileChainId = null">‹ {{ t('history.title') }}</NButton>
      </template>
      <template #header-extra>
        <NSelect v-model:value="mobileVersionId" :options="mobileVersionOptions" :aria-label="t('workspace.promptVersion')" />
      </template>
      <div v-if="mobileChain && mobileRecord" class="mobile-history-content" data-testid="mobile-history-detail">
        <div class="mobile-history-record-meta">
          <span>{{ mobileRecord.modelName || mobileRecord.modelKey }}</span>
          <time>{{ formatDate(mobileRecord.timestamp) }}</time>
        </div>
        <SourceAssetBadge v-if="getChainSource(mobileChain)" :source="getChainSource(mobileChain)!" />
        <details class="mobile-history-original">
          <summary>{{ t('promptOptimizer.originalPrompt') }}</summary>
          <OutputPlainText :content="mobileChain.rootRecord.originalPrompt" />
        </details>
        <details v-if="mobileRecord.iterationNote" class="mobile-history-original">
          <summary>{{ t('history.iterationNote') }}</summary>
          <OutputPlainText :content="mobileRecord.iterationNote" />
        </details>
        <OutputPlainText class="mobile-history-body" :content="mobileRecord.optimizedPrompt" />
      </div>
      <template #footer>
        <div v-if="mobileChain && mobileRecord" class="mobile-history-restore">
          <span>{{ t('workspace.title') }} · {{ getMobileModeLabel(mobileChain, mobileRecord) }}</span>
          <NButton type="primary" @click="reuse(mobileRecord, mobileChain)">{{ t('history.useThisVersion') }}</NButton>
        </div>
      </template>
    </NModal>
  </ManagementModalShell>
</template>

<script setup lang="ts">
import { Search, History, Ellipsis } from '@lucide/vue'
import OutputPlainText from './OutputPlainText.vue'
import NModal from "./common/AdaptiveModal.vue"
import ManagementModalShell from "./common/ManagementModalShell.vue"
import StudioEmptyState from "./common/StudioEmptyState.vue"
import { ref, watch, computed, type PropType } from 'vue'

import { useI18n } from 'vue-i18n'
import {
  NScrollbar, NSpace, NText, NTag, NButton, NInput, NSelect, NDropdown
} from 'naive-ui'
import type { PromptRecord, PromptRecordChain } from '@prompt-optimizer/core'
import { useConfirmDialog } from '../composables/ui/useConfirmDialog'
import { useToast } from '../composables/ui/useToast'
import { useWorkspaceLayout } from '../composables/ui/useWorkspaceLayout'
import SourceAssetBadge from './source/SourceAssetBadge.vue'
import { extractHistorySourceBinding } from '../utils/history-source-binding'
import { resolveSourceAssetRef } from '../utils/source-asset'

const props = defineProps({
  show: Boolean,
  history: {
    type: Array as PropType<PromptRecordChain[]>,
    default: () => []
  }
})

const { t } = useI18n()
const { isCompact } = useWorkspaceLayout()

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void
  (e: 'reuse', context: {
    record: PromptRecord,
    chainId: string,
    rootPrompt: string,
    chain: PromptRecordChain
  }): void
  (e: 'clear'): void
  (e: 'deleteChain', chainId: string): void
}>()

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const _toast = useToast()
const confirmDialog = useConfirmDialog()
const selectedChainId = ref<string | null>(null)
const searchQuery = ref('')
const mobileModeFilter = ref<string | null>(null)
const mobileChainId = ref<string | null>(null)
const mobileVersionId = ref<string | null>(null)
const mobileChain = computed(() => props.history.find(chain => chain.chainId === mobileChainId.value))
const mobileRecord = computed(() => mobileChain.value?.versions.find(record => record.id === mobileVersionId.value)
  ?? mobileChain.value?.currentRecord)
const mobileVersionOptions = computed(() => (mobileChain.value?.versions ?? []).slice().reverse().map(record => ({
  label: t('common.version', { version: record.version }), value: record.id,
})))
const mobileModeOptions = computed(() => [
  { value: 'system', label: t('workspace.systemMode') },
  { value: 'user', label: t('workspace.userMode') },
  { value: 'multi', label: t('contextMode.optimizationMode.message') },
  { value: 'variable', label: t('contextMode.optimizationMode.variable') },
  { value: 'text2image', label: t('image.capability.text2image') },
  { value: 'image2image', label: t('image.capability.image2image') },
  { value: 'multiimage', label: t('imageMode.multiimage') },
  { value: 'video', label: t('nav.videoMode') },
])

// Match the existing restore destination, including old image records' metadata.
const getMobileMode = (chain: PromptRecordChain, record = chain.currentRecord): string => {
  const type = chain.rootRecord.type as string
  if (type === 'videoOptimize') return 'video'
  if (type === 'userOptimize') return 'user'
  if (type === 'conversationMessageOptimize') return 'multi'
  if (type === 'contextUserOptimize') return 'variable'
  if (type === 'contextSystemOptimize' || type === 'contextIterate') {
    return chain.rootRecord.metadata?.optimizationMode === 'user' ? 'variable' : 'multi'
  }
  if (type === 'multiimageOptimize') return 'multiimage'
  if (type === 'image2imageOptimize') return 'image2image'
  if (type === 'text2imageOptimize') return 'text2image'
  if (['imageOptimize', 'contextImageOptimize', 'imageIterate'].includes(type)) {
    const metadata = record.metadata ?? chain.rootRecord.metadata
    return metadata?.hasInputImage === true ? 'image2image' : 'text2image'
  }
  return type !== 'optimize' && chain.rootRecord.metadata?.optimizationMode === 'user' ? 'user' : 'system'
}
const getMobileModeLabel = (chain: PromptRecordChain, record = chain.currentRecord) =>
  mobileModeOptions.value.find(option => option.value === getMobileMode(chain, record))?.label ?? ''
const mobileHistory = computed(() => filteredHistory.value.filter(chain =>
  !mobileModeFilter.value || getMobileMode(chain) === mobileModeFilter.value))
const openMobileChain = (chain: PromptRecordChain) => {
  mobileVersionId.value = chain.currentRecord.id
  mobileChainId.value = chain.chainId
}

// --- Close Logic ---
const close = () => {
  emit('update:show', false)
}


const sortedHistory = computed(() => {
  return props.history.slice().sort(
    (a, b) => (b.currentRecord.timestamp - a.currentRecord.timestamp) || a.chainId.localeCompare(b.chainId),
  )
})

const filteredHistory = computed(() => {
  if (!searchQuery.value) return sortedHistory.value
  
  const query = searchQuery.value.toLowerCase()
  return sortedHistory.value.filter(chain => {
    if (chain.rootRecord.originalPrompt.toLowerCase().includes(query)) return true

    return chain.versions.some(record => {
      if (record.optimizedPrompt.toLowerCase().includes(query)) return true
      if (record.iterationNote && record.iterationNote.toLowerCase().includes(query)) return true
      return false
    })
  })
})

const selectedChain = computed(() =>
  filteredHistory.value.find(chain => chain.chainId === selectedChainId.value) ?? filteredHistory.value[0]
)
watch(selectedChain, chain => { selectedChainId.value = chain?.chainId ?? null }, { immediate: true })

const handleClear = async () => {
  const confirmed = await confirmDialog.warning({
    title: t('common.warning'),
    content: t('history.confirmClear'),
    positiveText: t('common.confirm'),
    negativeText: t('common.cancel'),
  })
  if (!confirmed) return

  emit('clear')
}

watch(() => props.show, (newShow) => {
  if (!newShow) {
    searchQuery.value = ''
    mobileModeFilter.value = null
    mobileChainId.value = null
    mobileVersionId.value = null
  }
})

const formatDate = (timestamp: number) => {
  return new Date(timestamp).toLocaleString()
}

const reuse = (record: PromptRecord, chain: PromptRecordChain) => {
  emit('reuse', {
    record,
    chainId: chain.chainId,
    rootPrompt: chain.rootRecord.originalPrompt,
    chain
  })
  emit('update:show', false)
}

const getChainSource = (chain: PromptRecordChain) => {
  const source = extractHistorySourceBinding(chain.rootRecord, chain)
  return resolveSourceAssetRef(source.origin, source.assetBinding)
}

const getFunctionModeTagType = (recordType: string) => {
  if (recordType === 'videoOptimize') {
    return 'info'
  } else if (recordType.includes('image')) {
    return 'warning'
  } else if (recordType.includes('context')) {
    return 'primary'
  } else {
    return 'default'
  }
}

const getFunctionModeLabel = (recordType: string) => {
  if (recordType === 'videoOptimize') return t('nav.videoMode')

  const imageTypes = ['imageOptimize', 'contextImageOptimize', 'imageIterate', 'text2imageOptimize', 'image2imageOptimize', 'multiimageOptimize']

  const contextTypes = ['conversationMessageOptimize', 'contextSystemOptimize', 'contextUserOptimize', 'contextIterate']

  if (imageTypes.includes(recordType)) {
    return t('nav.imageMode')
  } else if (contextTypes.includes(recordType)) {
    return t('nav.contextMode')
  } else {
    return t('nav.basicMode')
  }
}

const deleteChain = async (chainId: string) => {
  const confirmed = await confirmDialog.warning({
    title: t('common.warning'),
    content: t('history.confirmDeleteChain'),
    positiveText: t('common.confirm'),
    negativeText: t('common.cancel'),
  })
  if (!confirmed) return

  emit('deleteChain', chainId)
}
</script>

<style scoped>
.desktop-history-body {
  display: grid;
  grid-template-columns: clamp(280px, 28%, 300px) minmax(0, 1fr);
  gap: var(--ui-space-4);
  flex: 1;
  min-height: 0;
}
.history-pane {
  display: flex;
  min-width: 0;
  min-height: 0;
}
.history-pane :deep(.desktop-history-scroll) {
  flex: 1;
  min-height: 0;
}
.history-sidebar {
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-lg);
  background: var(--ui-surface-subtle);
}
.history-chain-list, .history-detail {
  display: grid;
  gap: var(--ui-space-3);
}
.history-chain-list {
  gap: var(--ui-space-1);
  padding: var(--ui-space-2);
}
.history-list-row {
  position: relative;
}
.history-chain {
  display: grid;
  gap: var(--ui-space-2);
  width: 100%;
  padding: var(--ui-space-3);
  border: 1px solid transparent;
  border-radius: var(--ui-radius-md);
  background: transparent;
  color: var(--ui-text-1);
  font: inherit;
  text-align: start;
  cursor: pointer;
}
.history-chain:hover {
  background: var(--ui-surface-hover);
}
.history-chain[aria-pressed="true"] {
  border-color: var(--ui-accent-border);
  background: var(--ui-surface-active);
}
.history-chain:focus-visible {
  outline: 2px solid var(--ui-accent);
  outline-offset: -2px;
}
.history-chain-meta, .history-chain-footer, .history-detail-header, .history-record-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--ui-space-1) var(--ui-space-2);
  color: var(--ui-text-2);
  font-size: var(--ui-text-xs);
  overflow-wrap: anywhere;
}
.history-chain-meta {
  justify-content: space-between;
}
.history-chain-footer {
  padding-inline-end: var(--ui-space-6);
}
.history-list-source {
  position: absolute;
  inset-inline-end: var(--ui-space-3);
  bottom: var(--ui-space-2);
}
.history-mode, .history-version {
  padding: 1px var(--ui-space-1);
  border-radius: var(--ui-radius-xs);
  background: var(--ui-surface-muted);
  font-weight: 600;
}
.history-version {
  font-family: var(--ui-font-mono);
}
.history-excerpt {
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  font-weight: 500;
  overflow-wrap: anywhere;
}
.history-detail-header {
  padding-bottom: var(--ui-space-3);
  border-bottom: 1px solid var(--ui-divider);
}
.history-detail-header :deep(.n-button), .history-record-header :deep(.n-button) {
  margin-inline-start: auto;
}
.history-original, .history-record {
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-lg);
}
.history-original {
  padding: var(--ui-space-3);
  background: var(--ui-surface-subtle);
}
.history-detail h3 {
  margin: 0;
  color: var(--ui-text-2);
  font-size: var(--ui-text-xs);
  font-weight: 600;
}
.history-prompt {
  max-height: 36vh;
  margin: var(--ui-space-1) 0 0;
  overflow: auto;
  color: var(--ui-text-1);
  line-height: 1.65;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.history-record {
  overflow: hidden;
  background: var(--ui-surface);
}
.history-record-header {
  padding: var(--ui-space-2) var(--ui-space-3);
  border-bottom: 1px solid var(--ui-divider);
  background: var(--ui-surface-subtle);
}
.history-record-content {
  display: block;
  padding: var(--ui-space-3);
}
.history-record-content p + h3 {
  margin-top: var(--ui-space-3);
}
.history-empty {
  grid-column: 1 / -1;
}

:global(.workspace-compact .history-manager--compact.adaptive-modal-page > .n-card-header),
:global(.workspace-compact .mobile-history-detail.adaptive-modal-page > .n-card-header) {
  padding: 10px 12px;
  gap: 8px;
}
:global(.workspace-compact .history-manager--compact.adaptive-modal-page > .n-card-content),
:global(.workspace-compact .mobile-history-detail.adaptive-modal-page > .n-card-content) {
  padding: 12px !important;
}
:global(.workspace-compact .mobile-history-detail.adaptive-modal-page > .n-card__footer) {
  padding: 10px 12px max(10px, env(safe-area-inset-bottom));
}
.mobile-history-filters {
  display: grid;
  gap: 8px;
}
.mobile-history-list-actions, .mobile-history-row-meta, .mobile-history-record-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.mobile-history-list-actions {
  margin: 4px 0;
}
.mobile-history-row {
  display: flex;
  align-items: flex-start;
  gap: 4px;
  border-bottom: 1px solid var(--compact-border);
}
.mobile-history-open {
  appearance: none;
  border: 0;
  padding: 12px 0;
  background: transparent;
  color: inherit;
  text-align: left;
  min-width: 0;
  flex: 1;
  cursor: pointer;
  font: inherit;
}
.mobile-history-row-meta {
  font-size: 12px;
  color: var(--compact-muted);
}
.mobile-history-row-meta strong {
  color: var(--compact-ink);
  font-weight: 600;
}
.mobile-history-summary {
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  overflow-wrap: anywhere;
  line-height: 1.6;
  margin: 6px 0;
  font-size: 14px;
}
.mobile-history-open time, .mobile-history-record-meta {
  color: var(--compact-muted);
  font-size: 11px;
}
.mobile-history-row > :deep(.n-button) {
  margin-top: 4px;
}
.mobile-history-content {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.mobile-history-original {
  border-bottom: 1px solid var(--compact-border);
  padding-bottom: 8px;
}
.mobile-history-original summary {
  cursor: pointer;
  color: var(--compact-muted);
  font-size: 12px;
}
.mobile-history-content pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: inherit;
  font-size: 14px;
  line-height: 1.65;
  margin: 0;
}
.mobile-history-original pre {
  margin-top: 8px;
  font-size: 13px;
}
.mobile-history-restore {
  display: flex;
  align-items: center;
  gap: 12px;
  justify-content: space-between;
}
.mobile-history-restore > span {
  min-width: 0;
  font-size: 12px;
  color: var(--compact-muted);
}
.mobile-history-restore > :deep(.n-button) {
  flex-shrink: 0;
}
</style> 
