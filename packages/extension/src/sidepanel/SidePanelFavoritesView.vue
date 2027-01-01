<template>
  <div class="sp-favorites" data-testid="sp-favorites-view">
    <!-- List View -->
    <template v-if="viewMode === 'list'">
      <div class="sp-fav-toolbar">
        <NInput
          v-model:value="keyword"
          size="small"
          clearable
          class="sp-fav-search"
          :placeholder="t('favorites.manager.searchPlaceholder')"
          data-testid="sp-fav-search"
        />
        <NButton size="small" type="primary" data-testid="sp-fav-add" @click="openCreateForm()">
          + {{ t('workspace.sidepanel.newFavorite') }}
        </NButton>
      </div>

      <div class="sp-fav-filters" role="group">
        <button
          v-for="pill in filterPills"
          :key="pill.key"
          type="button"
          class="sp-filter-pill"
          :aria-pressed="modeFilter === pill.key"
          @click="modeFilter = pill.key"
        >
          {{ pill.label }}
        </button>
      </div>

      <div class="sp-fav-list" data-testid="sp-fav-list">
        <div v-if="filteredFavorites.length === 0" class="sp-fav-empty">
          <NEmpty
            size="small"
            :description="keyword ? t('favorites.manager.emptySearchResult') : t('favorites.manager.emptyDescription')"
          />
        </div>

        <article
          v-for="fav in filteredFavorites"
          :key="fav.id"
          class="sp-fav-card"
          role="button"
          tabindex="0"
          data-testid="sp-fav-card"
          @click="openDetail(fav)"
          @keydown.enter="openDetail(fav)"
        >
          <div class="sp-fav-card__top">
            <span class="sp-fav-card__title">{{ fav.title }}</span>
            <NButton
              size="tiny"
              quaternary
              circle
              :title="t('favorites.manager.card.copyContent')"
              :aria-label="t('favorites.manager.card.copyContent')"
              data-testid="sp-fav-card-copy"
              @click.stop="copyFavoriteContent(fav)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <rect x="9" y="9" width="13" height="13" rx="2" />
                <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
              </svg>
            </NButton>
          </div>
          <p class="sp-fav-card__preview">{{ fav.content }}</p>
          <div class="sp-fav-card__meta">
            <NTag size="tiny" :bordered="false" :type="getModeTagType(fav)">
              {{ getModeLabel(fav) }}
            </NTag>
            <NTag v-if="getVariableCount(fav) > 0" size="tiny" :bordered="false" type="info">
              {{ t('favorites.manager.card.variableCount', { count: getVariableCount(fav) }) }}
            </NTag>
            <span class="sp-fav-card__uses">{{ t('workspace.sidepanel.useCountShort', { count: fav.useCount }) }}</span>
          </div>
        </article>
      </div>
    </template>

    <!-- In-Panel Detail View (no modal, no double ×!) -->
    <template v-else-if="viewMode === 'detail' && selectedFavorite">
      <div class="sp-sub-header">
        <NButton size="tiny" quaternary data-testid="sp-fav-back" @click="viewMode = 'list'">
          ← {{ t('favorites.manager.preview.backToList') }}
        </NButton>
        <div class="sp-sub-actions">
          <NButton size="tiny" secondary data-testid="sp-fav-detail-copy" @click="copyFavoriteContent(selectedFavorite)">
            {{ t('workspace.sidepanel.copyOriginal') }}
          </NButton>
          <NButton size="tiny" type="primary" data-testid="sp-fav-send-optimize" @click="sendSelectedToOptimize">
            {{ t('workspace.sidepanel.sendToOptimize') }}
          </NButton>
        </div>
      </div>

      <div class="sp-detail-scroll" data-testid="sp-fav-detail">
        <div class="sp-detail-head">
          <h2 class="sp-detail-title">{{ selectedFavorite.title }}</h2>
          <div class="sp-detail-tags">
            <NTag size="tiny" :bordered="false" :type="getModeTagType(selectedFavorite)">
              {{ getModeLabel(selectedFavorite) }}
            </NTag>
            <NTag v-for="tag in selectedFavorite.tags" :key="tag" size="tiny" :bordered="false">
              {{ tag }}
            </NTag>
          </div>
        </div>

        <section class="sp-detail-content-box">
          <div class="sp-detail-section-label">{{ t('favorites.manager.preview.contentTitle') }}</div>
          <pre class="sp-detail-content">{{ selectedFavorite.content }}</pre>
        </section>

        <FavoriteVariableQuickCopy
          :content="selectedFavorite.content"
          :reproducibility="selectedReproducibility"
          :favorite-id="selectedFavorite.id"
        />
      </div>
    </template>

    <!-- In-Panel Create View (no modal, no double ×!) -->
    <template v-else>
      <div class="sp-sub-header">
        <NButton size="tiny" quaternary data-testid="sp-fav-form-cancel" @click="cancelCreate">
          ← {{ t('common.cancel') }}
        </NButton>
        <span class="sp-sub-title">{{ t('workspace.sidepanel.saveToLibrary') }}</span>
      </div>

      <div class="sp-form-scroll" data-testid="sp-fav-create-form">
        <label class="sp-field">
          <span class="sp-field__label">{{ t('favorites.dialog.titleLabel') }}</span>
          <NInput
            v-model:value="formTitle"
            size="small"
            maxlength="100"
            :placeholder="t('favorites.dialog.titlePlaceholder')"
            data-testid="sp-fav-form-title"
          />
        </label>

        <div class="sp-field">
          <span class="sp-field__label">{{ t('favorites.dialog.optimizationModeLabel') }}</span>
          <div class="sp-segmented" role="group">
            <button
              v-for="item in createModeOptions"
              :key="item.value"
              type="button"
              class="sp-segmented__btn"
              :aria-pressed="formMode === item.value"
              :data-testid="`sp-fav-form-mode-${item.value}`"
              @click="formMode = item.value"
            >
              {{ item.label }}
            </button>
          </div>
        </div>

        <label class="sp-field">
          <span class="sp-field__label">{{ t('favorites.dialog.contentTitle') }}</span>
          <NInput
            v-model:value="formContent"
            type="textarea"
            :autosize="{ minRows: 5, maxRows: 10 }"
            :placeholder="t('favorites.dialog.contentPlaceholder')"
            data-testid="sp-fav-form-content"
          />
        </label>

        <label class="sp-field">
          <span class="sp-field__label">{{ t('favorites.dialog.tagsLabel') }}</span>
          <NInput
            v-model:value="formTags"
            size="small"
            :placeholder="t('workspace.sidepanel.tagsPlaceholder')"
            data-testid="sp-fav-form-tags"
          />
        </label>

        <div class="sp-form-footer">
          <NButton size="small" quaternary @click="cancelCreate">{{ t('common.cancel') }}</NButton>
          <NButton
            size="small"
            type="primary"
            :loading="saving"
            :disabled="!formTitle.trim() || !formContent.trim()"
            data-testid="sp-fav-form-save"
            @click="submitCreate"
          >
            {{ t('favorites.dialog.save') }}
          </NButton>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  deriveFavoriteTitleFromSelection,
  dispatchFavoriteUpdatedEvent,
  FAVORITE_UPDATED_EVENT,
  FavoriteVariableQuickCopy,
  NButton,
  NEmpty,
  NInput,
  NTag,
  parseFavoriteReproducibility,
  useI18n,
  useToast,
  VARIABLE_VALIDATION,
  type AppServices,
  type FavoritePrompt,
} from '@prompt-optimizer/ui'
import type { SidePanelOptimizeMode } from './types'

type FilterKey = 'all' | 'user' | 'system' | 'text2image' | 'video'
type PanelViewMode = 'list' | 'detail' | 'create'

const props = defineProps<{
  services: AppServices
}>()

const emit = defineEmits<{
  'send-to-optimize': [payload: { content: string; mode: SidePanelOptimizeMode }]
}>()

const { t } = useI18n()
const toast = useToast()

const favorites = ref<FavoritePrompt[]>([])
const keyword = ref('')
const modeFilter = ref<FilterKey>('all')
const viewMode = ref<PanelViewMode>('list')
const selectedFavoriteId = ref<string | null>(null)

const formTitle = ref('')
const formContent = ref('')
const formMode = ref<SidePanelOptimizeMode>('user')
const formTags = ref('')
const saving = ref(false)

const createModeOptions = computed<Array<{ value: SidePanelOptimizeMode; label: string }>>(() => [
  { value: 'user', label: t('workspace.sidepanel.modeUser') },
  { value: 'system', label: t('workspace.sidepanel.modeSystem') },
  { value: 'text2image', label: t('workspace.sidepanel.modeText2Image') },
  { value: 'video', label: t('workspace.sidepanel.modeVideo') },
])

const filterPills = computed<Array<{ key: FilterKey; label: string }>>(() => [
  { key: 'all', label: t('workspace.sidepanel.filterAll') },
  { key: 'user', label: t('workspace.sidepanel.modeUser') },
  { key: 'system', label: t('workspace.sidepanel.modeSystem') },
  { key: 'text2image', label: t('workspace.sidepanel.modeText2Image') },
  { key: 'video', label: t('workspace.sidepanel.modeVideo') },
])

const selectedFavorite = computed(() =>
  favorites.value.find((item) => item.id === selectedFavoriteId.value) || null,
)

const selectedReproducibility = computed(() =>
  selectedFavorite.value ? parseFavoriteReproducibility(selectedFavorite.value) : undefined,
)

const filteredFavorites = computed(() => {
  const q = keyword.value.trim().toLowerCase()
  return favorites.value.filter((item) => {
    if (modeFilter.value === 'user' && !(item.functionMode === 'basic' && item.optimizationMode === 'user')) return false
    if (modeFilter.value === 'system' && !(item.functionMode === 'basic' && item.optimizationMode === 'system')) return false
    if (modeFilter.value === 'text2image' && item.functionMode !== 'image') return false
    if (modeFilter.value === 'video' && item.functionMode !== 'video') return false
    if (!q) return true
    return (
      item.title.toLowerCase().includes(q) ||
      item.content.toLowerCase().includes(q) ||
      item.tags.some((tag) => tag.toLowerCase().includes(q))
    )
  })
})

const getVariableCount = (fav: FavoritePrompt): number => {
  const fromMeta = parseFavoriteReproducibility(fav).variableCount
  if (fromMeta > 0) return fromMeta
  const matches = new Set<string>()
  const regex = new RegExp(VARIABLE_VALIDATION.VARIABLE_SCAN_PATTERN.source, 'gu')
  let m: RegExpExecArray | null
  while ((m = regex.exec(fav.content || '')) !== null) {
    if (m[1]?.trim()) matches.add(m[1].trim())
  }
  return matches.size
}

const getModeLabel = (fav: FavoritePrompt): string => {
  if (fav.functionMode === 'image') return t('favorites.manager.card.functionMode.image')
  if (fav.functionMode === 'video') return t('favorites.manager.card.functionMode.video')
  if (fav.optimizationMode === 'system') return t('workspace.systemMode')
  if (fav.optimizationMode === 'user') return t('workspace.userMode')
  return t('favorites.manager.card.functionMode.basic')
}

const getModeTagType = (fav: FavoritePrompt): 'default' | 'info' | 'warning' | 'success' => {
  if (fav.functionMode === 'image') return 'success'
  if (fav.optimizationMode === 'user') return 'warning'
  if (fav.optimizationMode === 'system') return 'info'
  return 'default'
}

const loadFavorites = async () => {
  try {
    favorites.value = await props.services.favoriteManager.getFavorites()
  } catch (error) {
    console.warn('[SidePanelFavoritesView] Failed to load favorites:', error)
  }
}

const openDetail = (fav: FavoritePrompt) => {
  selectedFavoriteId.value = fav.id
  viewMode.value = 'detail'
}

const openCreateForm = (prefill?: { content?: string; title?: string; mode?: SidePanelOptimizeMode }) => {
  const content = prefill?.content || ''
  formContent.value = content
  formTitle.value = prefill?.title || deriveFavoriteTitleFromSelection(content, 30)
  formMode.value = prefill?.mode || 'user'
  formTags.value = ''
  viewMode.value = 'create'
}

const cancelCreate = () => {
  viewMode.value = selectedFavorite.value ? 'detail' : 'list'
}

const submitCreate = async () => {
  const title = formTitle.value.trim()
  const content = formContent.value.trim()
  if (!title || !content || saving.value) return
  saving.value = true
  try {
    const tags = formTags.value
      .split(/[,，]/)
      .map((item) => item.trim())
      .filter(Boolean)
    const modeFields = formMode.value === 'text2image'
      ? { functionMode: 'image' as const, imageSubMode: 'text2image' as const, optimizationMode: 'user' as const }
      : formMode.value === 'video'
        ? { functionMode: 'video' as const, optimizationMode: 'user' as const }
        : { functionMode: 'basic' as const, optimizationMode: formMode.value }
    const id = await props.services.favoriteManager.addFavorite({
      title,
      content,
      tags,
      ...modeFields,
    })
    dispatchFavoriteUpdatedEvent(id)
    await loadFavorites()
    selectedFavoriteId.value = id
    viewMode.value = 'detail'
    toast.success(t('favorites.dialog.messages.saveSuccess'))
  } catch (error) {
    console.error('[SidePanelFavoritesView] Failed to save favorite:', error)
    toast.error(t('favorites.dialog.messages.saveFailed'))
  } finally {
    saving.value = false
  }
}

const copyFavoriteContent = async (fav: FavoritePrompt) => {
  try {
    await navigator.clipboard.writeText(fav.content)
    toast.success(t('favorites.manager.actions.copySuccess'))
    await props.services.favoriteManager.incrementUseCount(fav.id).catch(() => {})
    await loadFavorites()
  } catch {
    toast.error(t('favorites.manager.actions.copyFailed'))
  }
}

const sendSelectedToOptimize = () => {
  if (!selectedFavorite.value) return
  const targetMode: SidePanelOptimizeMode = selectedFavorite.value.functionMode === 'video'
    ? 'video'
    : selectedFavorite.value.functionMode === 'image'
      ? 'text2image'
      : selectedFavorite.value.optimizationMode === 'system'
        ? 'system'
        : 'user'
  emit('send-to-optimize', {
    content: selectedFavorite.value.content,
    mode: targetMode,
  })
}

const handleExternalFavoriteUpdated = () => {
  void loadFavorites()
}

onMounted(() => {
  void loadFavorites()
  window.addEventListener(FAVORITE_UPDATED_EVENT, handleExternalFavoriteUpdated)
})

onBeforeUnmount(() => {
  window.removeEventListener(FAVORITE_UPDATED_EVENT, handleExternalFavoriteUpdated)
})

defineExpose({ openCreateForm, loadFavorites, showList: () => { viewMode.value = 'list' } })
</script>

<style scoped>
.sp-favorites {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 10px 12px 12px;
  gap: 8px;
  box-sizing: border-box;
  overflow: hidden;
}

.sp-fav-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}

.sp-fav-search {
  flex: 1;
  min-width: 0;
}

.sp-fav-filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  flex-shrink: 0;
}

.sp-filter-pill {
  border: 1px solid transparent;
  background: transparent;
  color: var(--ui-text-2);
  font: inherit;
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 6px;
  cursor: pointer;
}

.sp-filter-pill[aria-pressed="true"] {
  background: var(--ui-accent-soft);
  border-color: var(--ui-accent-border);
  color: var(--ui-accent);
  font-weight: 600;
}

.sp-fav-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-right: 2px;
}

.sp-fav-empty {
  padding: 36px 12px;
}

.sp-fav-card {
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  background: var(--ui-surface);
  padding: 10px 12px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 6px;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.sp-fav-card:hover {
  border-color: var(--ui-border-strong);
  background: var(--ui-surface-subtle);
}

.sp-fav-card__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.sp-fav-card__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sp-fav-card__preview {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--ui-text-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}

.sp-fav-card__meta {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.sp-fav-card__uses {
  margin-left: auto;
  font-size: 11px;
  color: var(--ui-text-3);
}

.sp-sub-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--ui-border);
  flex-shrink: 0;
}

.sp-sub-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-text-1);
}

.sp-sub-actions {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.sp-detail-scroll,
.sp-form-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding-right: 2px;
}

.sp-detail-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.sp-detail-title {
  margin: 0;
  font-size: 14px;
  font-weight: 650;
  color: var(--ui-text-1);
  line-height: 1.4;
}

.sp-detail-tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.sp-detail-content-box {
  border: 1px solid var(--ui-border);
  border-radius: 10px;
  background: var(--ui-surface-subtle);
  padding: 10px 12px;
}

.sp-detail-section-label {
  font-size: 11px;
  font-weight: 600;
  color: var(--ui-text-3);
  margin-bottom: 6px;
}

.sp-detail-content {
  margin: 0;
  font-family: inherit;
  font-size: 13px;
  line-height: 1.65;
  color: var(--ui-text-1);
  white-space: pre-wrap;
  word-break: break-word;
}

.sp-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.sp-field__label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ui-text-2);
}

.sp-segmented {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  width: 100%;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  background: var(--ui-surface-subtle);
  border: 1px solid var(--ui-border);
  box-sizing: border-box;
}

.sp-segmented__btn {
  border: 0;
  background: transparent;
  color: var(--ui-text-2);
  font: inherit;
  font-size: 12px;
  padding: 4px 6px;
  border-radius: 5px;
  cursor: pointer;
  white-space: nowrap;
}

.sp-segmented__btn[aria-pressed="true"] {
  background: var(--ui-surface);
  color: var(--ui-text-1);
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.sp-form-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 4px;
}
</style>
