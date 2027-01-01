<template>
  <div
    class="favorites-manager-shell"
    :class="{ 'favorites-manager-shell--page': isPageLayout, 'favorites-manager-shell--compact': isMobile }"
  >
    <div class="favorites-manager-toolbar">
      <div class="favorites-manager-toolbar-row favorites-manager-toolbar-row--primary">
        <div v-if="$slots['toolbar-leading']" class="favorites-manager-toolbar-leading">
          <slot name="toolbar-leading" />
        </div>

        <NInput
          v-model:value="searchKeyword"
          :placeholder="t('favorites.manager.searchPlaceholder')"
          clearable
          class="favorites-manager-search"
          @update:value="handleSearch"
        >
          <template #prefix>
            <NIcon :size="16"><Search /></NIcon>
          </template>
        </NInput>

        <div v-show="!isMobile || filtersExpanded" class="favorites-manager-filters">
          <CategoryTreeSelect
            v-model="selectedCategory"
            :categories="categories"
            :style="'width: 100%; min-width: 0;'"
            :placeholder="t('favorites.manager.allCategories')"
            show-all-option
            @change="handleFilterChange"
            @category-updated="handleCategoryUpdated"
          />

          <NSelect
            v-model:value="selectedTags"
            :options="tagOptions"
            :placeholder="t('favorites.manager.allTags')"
            multiple
            clearable
            filterable
            max-tag-count="responsive"
            class="favorites-manager-tag-select"
            @update:value="handleFilterChange"
          />
        </div>

        <div class="favorites-manager-actions">
          <NButton v-if="isMobile" secondary :type="filtersExpanded || selectedCategory || selectedTags.length ? 'primary' : 'default'"
            :aria-expanded="filtersExpanded" data-testid="favorites-manager-filters-toggle" @click="filtersExpanded = !filtersExpanded">
            {{ `${t('favorites.dialog.categoryLabel')} / ${t('favorites.dialog.tagsLabel')}` }}<span v-if="selectedCategory || selectedTags.length"> · {{ (selectedCategory ? 1 : 0) + selectedTags.length }}</span>
          </NButton>
          <NDropdown
            :trigger="isMobile ? 'click' : 'hover'"
            :options="actionMenuOptions"
            @select="handleActionMenuSelect"
          >
            <NButton secondary :size="isMobile ? 'medium' : 'small'" :aria-label="t('common.actions')" data-testid="favorites-manager-actions">
              <template #icon>
                <NIcon :size="16"><DotsVertical /></NIcon>
              </template>
            </NButton>
          </NDropdown>

          <NButton v-if="!isMobile" secondary size="small" data-testid="favorites-manager-import" @click="openImportPanel">
            <template #icon>
              <NIcon :size="16"><Upload /></NIcon>
            </template>
            <span class="button-text">{{ t('favorites.manager.import') }}</span>
          </NButton>

          <NButton type="primary" :size="isMobile ? 'medium' : 'small'" data-testid="favorites-manager-add" @click="handleCreateFavorite">
            <template #icon>
              <NIcon :size="16"><Plus /></NIcon>
            </template>
            <span class="button-text">{{ t('favorites.manager.add') }}</span>
          </NButton>
        </div>
      </div>

      <div
        v-show="favorites.length && (visibleModeFilterOptions.length > 1 || popularTagFilters.length)"
        class="favorites-manager-toolbar-row favorites-manager-toolbar-row--discovery"
      >
        <div class="favorites-manager-mode-filter" data-testid="favorites-manager-mode-filter">
          <button
            type="button"
            class="favorites-manager-filter-pill"
            v-for="option in visibleModeFilterOptions"
            :key="option.value"
            :aria-pressed="selectedModeFilter === option.value"
            :disabled="option.count === 0 && option.value !== selectedModeFilter"
            :data-testid="`favorites-manager-mode-filter-${option.value}`"
            @click="handleModeFilterChange(option.value)"
          >
            <span class="favorites-manager-filter-label">{{ option.label }}</span>
            <span class="favorites-manager-filter-count">{{ option.count }}</span>
          </button>
        </div>

        <div
          v-if="popularTagFilters.length > 0"
          v-show="!isMobile || filtersExpanded"
          class="favorites-manager-tag-cloud"
          data-testid="favorites-manager-tag-cloud"
        >
          <NText depth="3" class="favorites-manager-tag-cloud-label">
            {{ t('favorites.manager.popularTags') }}
          </NText>
          <button
            type="button"
            class="favorites-manager-filter-pill"
            v-for="tag in popularTagFilters"
            :key="tag.value"
            :aria-pressed="selectedTags.includes(tag.value)"
            :data-testid="`favorites-manager-popular-tag-${tag.value}`"
            @click="handlePopularTagToggle(tag.value)"
          >
            <span class="favorites-manager-filter-label">{{ tag.label }}</span>
            <span class="favorites-manager-filter-count">{{ tag.count }}</span>
          </button>
        </div>
      </div>
    </div>

    <div
      class="favorites-manager-workspace"
      :class="{
        'favorites-manager-workspace--mobile': isMobile,
        'favorites-manager-workspace--page': isPageLayout,
      }"
      data-testid="favorites-manager-workspace"
    >
      <NCard
        size="small"
        :segmented="{ content: true }"
        class="favorites-manager-pane favorites-manager-pane--list"
        :class="{ 'favorites-manager-pane--library': isPageLayout }"
      >
        <template #header>
          <div class="favorites-manager-pane-header">
            <NText strong>{{ t('favorites.manager.preview.listTitle') }}</NText>
            <NText depth="3">{{ t('favorites.manager.totalCount', { count: filteredFavorites.length }) }}</NText>
          </div>
        </template>

        <component :is="isMobile && isPageLayout ? 'div' : NScrollbar" class="favorites-manager-scroll">
          <div v-if="paginatedFavorites.length === 0" class="favorites-manager-empty">
            <StudioEmptyState
              :icon="Bookmark"
              :title="t('favorites.title')"
              :compact="isMobile"
              :description="searchKeyword ? t('favorites.manager.emptySearchResult') : t('favorites.manager.emptyDescription')"
            >
              <template v-if="isMobile && !searchKeyword && favorites.length === 0" #extra>
                <NButton secondary size="small" @click="openImportPanel">
                  {{ t('favorites.manager.import') }}
                </NButton>
              </template>
            </StudioEmptyState>
          </div>

          <div v-else-if="isPageLayout" class="favorites-manager-grid">
            <FavoriteWorkspaceListItem
              v-for="favorite in paginatedFavorites"
              :key="favorite.id"
              variant="card"
              :favorite="favorite"
              :category="getCategoryById(favorite.category)"
              :is-selected="selectedFavorite?.id === favorite.id && workspaceMode === 'detail'"
              :show-quick-actions="!isMobile"
              :show-compact-copy="isMobile"
              @select="handleSelectFavorite"
              @edit="handleEditFavorite"
              @delete="handleDeleteFavorite"
              @copy="handleCopyFavorite"
              @use="handleUseFavorite"
            />
          </div>

          <NSpace v-else vertical :size="12" class="favorites-manager-list">
            <FavoriteWorkspaceListItem
              v-for="favorite in paginatedFavorites"
              :key="favorite.id"
              :favorite="favorite"
              :category="getCategoryById(favorite.category)"
              :is-selected="selectedFavorite?.id === favorite.id && workspaceMode === 'detail'"
              @select="handleSelectFavorite"
              @edit="handleEditFavorite"
              @delete="handleDeleteFavorite"
            />
          </NSpace>
        </component>

        <template v-if="showPagination" #footer>
          <div class="favorites-manager-pagination">
            <NPagination
              v-model:page="currentPage"
              :page-size="pageSize"
              :item-count="filteredFavorites.length"
              :page-slot="5"
              data-testid="favorites-manager-pagination"
              :data-page-size="pageSize"
            />
          </div>
        </template>
      </NCard>
    </div>

    <FavoriteAssetPanelDialog
      v-model:show="assetPanelVisible"
      :mode="workspaceMode"
      :favorite="assetPanelFavorite"
      :category="getCategoryById(assetPanelFavorite?.category)"
      @copy="handleCopyFavorite"
      @use="handleUseFavorite"
      @share="handleShareFavorite"
      @edit="handleEditFavorite"
      @delete="handleDeleteFavorite"
      @favorite-updated="handleFavoriteDetailUpdated"
      @category-updated="handleCategoryUpdated"
      @saved="handleEditorSaved"
      @imported="handleImportCompleted"
    />

    <FavoriteShareExportDialog
      v-model:show="shareExportVisible"
      :favorite="shareExportFavorite"
    />

    <NModal
      :show="categoryManagerVisible"
      preset="card"
      :title="t('favorites.manager.categoryManager.title')"
      :mask-closable="true"
      :style="{ width: 'min(800px, 90vw)', height: 'min(600px, 80vh)' }"
      @update:show="categoryManagerVisible = $event"
    >
      <CategoryManager @category-updated="handleCategoryUpdated" />
    </NModal>

    <TagManager
      :show="tagManagerVisible"
      @update:show="tagManagerVisible = $event"
      @updated="loadFavorites"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, h, inject, onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'

import { useDebounceFn } from '@vueuse/core'
import {
  NButton,
  NCard,
  NDropdown,
  NIcon,
  NInput,
  NPagination,
  NScrollbar,
  NSelect,
  NSpace,
  NText,
} from 'naive-ui'
import { Bookmark, EllipsisVertical as DotsVertical, Download, Folder, Plus, Search, Tags, Trash2 as Trash, Upload } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import type { FavoriteCategory, FavoritePrompt } from '@prompt-optimizer/core'

import { useFavoriteInitializer } from '../composables/storage/useFavoriteInitializer'
import { useConfirmDialog } from '../composables/ui/useConfirmDialog'
import { useToast } from '../composables/ui/useToast'
import type { AppServices } from '../types/services'
import { getI18nErrorMessage } from '../utils/error'
import {
  dispatchFavoriteUpdatedEvent,
  FAVORITE_UPDATED_EVENT,
  getFavoriteUpdatedEventDetail,
} from '../utils/favorite-events'
import { normalizeFavoriteFunctionMode, type NormalizedFavoriteFunctionMode } from '../utils/favorite-mode'
import { createFavoriteResourcePackage } from '../utils/favorite-resource-package'
import StudioEmptyState from './common/StudioEmptyState.vue'
import CategoryManager from './CategoryManager.vue'
import NModal from './common/AdaptiveModal.vue'
import CategoryTreeSelect from './CategoryTreeSelect.vue'
import FavoriteAssetPanelDialog from './favorites/FavoriteAssetPanelDialog.vue'
import FavoriteShareExportDialog from './favorites/FavoriteShareExportDialog.vue'
import FavoriteWorkspaceListItem from './FavoriteWorkspaceListItem.vue'
import TagManager from './TagManager.vue'

type WorkspaceMode = 'detail' | 'edit' | 'create' | 'import'
type LibraryLayout = 'modal' | 'page'
type FavoriteModeFilterKey =
  | 'all'
  | 'basic-system'
  | 'basic-user'
  | 'context-system'
  | 'context-user'
  | 'image-text2image'
  | 'image-image2image'
  | 'image-multiimage'
  | 'video-create'

interface FavoriteModeFilterDefinition {
  value: Exclude<FavoriteModeFilterKey, 'all'>
  functionMode: NormalizedFavoriteFunctionMode
  optimizationMode?: FavoritePrompt['optimizationMode']
  imageSubMode?: FavoritePrompt['imageSubMode']
}

const favoriteModeFilterDefinitions: FavoriteModeFilterDefinition[] = [
  { value: 'basic-system', functionMode: 'basic', optimizationMode: 'system' },
  { value: 'basic-user', functionMode: 'basic', optimizationMode: 'user' },
  { value: 'context-system', functionMode: 'context', optimizationMode: 'system' },
  { value: 'context-user', functionMode: 'context', optimizationMode: 'user' },
  { value: 'image-text2image', functionMode: 'image', imageSubMode: 'text2image' },
  { value: 'image-image2image', functionMode: 'image', imageSubMode: 'image2image' },
  { value: 'image-multiimage', functionMode: 'image', imageSubMode: 'multiimage' },
  { value: 'video-create', functionMode: 'video' },
]

const favoriteModeFilterKeys = new Set<FavoriteModeFilterKey>([
  'all',
  ...favoriteModeFilterDefinitions.map((definition) => definition.value),
])

const isFavoriteModeFilterKey = (value: unknown): value is FavoriteModeFilterKey =>
  typeof value === 'string' && favoriteModeFilterKeys.has(value as FavoriteModeFilterKey)

const { t } = useI18n()

const props = withDefaults(defineProps<{
  active?: boolean
  layout?: LibraryLayout
  initialModeFilter?: FavoriteModeFilterKey
  useFavorite?: (favorite: FavoritePrompt, options?: { applyExample?: boolean; exampleId?: string; exampleIndex?: number }) => boolean | Promise<boolean>
}>(), {
  active: true,
  layout: 'modal',
  initialModeFilter: 'all',
})

const emit = defineEmits<{
  'use-favorite': [favorite: FavoritePrompt, options?: { applyExample?: boolean; exampleId?: string; exampleIndex?: number }]
}>()

const services = inject<Ref<AppServices | null> | null>('services', null)
const message = useToast()
const confirmDialog = useConfirmDialog()

let ensuredDefaultCategoryManager: NonNullable<AppServices['favoriteManager']> | null = null

const ensureDefaultCategoriesForManager = async (
  manager = services?.value?.favoriteManager,
) => {
  if (!manager || manager === ensuredDefaultCategoryManager) return

  const { ensureDefaultCategories } = useFavoriteInitializer(manager)
  await ensureDefaultCategories()
  ensuredDefaultCategoryManager = manager
}

const favorites = ref<FavoritePrompt[]>([])
const categories = ref<FavoriteCategory[]>([])
const currentPage = ref(1)
const searchKeyword = ref('')
const selectedModeFilter = ref<FavoriteModeFilterKey>('all')
const selectedCategory = ref<string>('')
const selectedTags = ref<string[]>([])
const selectedFavorite = ref<FavoritePrompt | null>(null)
const workspaceMode = ref<WorkspaceMode>('detail')
const taskFavorite = ref<FavoritePrompt | null>(null)
const assetPanelVisible = ref(false)
const viewportWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1440)

const filtersExpanded = ref(false)
const categoryManagerVisible = ref(false)
const tagManagerVisible = ref(false)
const shareExportVisible = ref(false)
const shareExportFavorite = ref<FavoritePrompt | null>(null)

const isPageLayout = computed(() => props.layout === 'page')
const isMobile = computed(() => viewportWidth.value < 1024)

const pageSize = computed(() => {
  if (isPageLayout.value) {
    if (viewportWidth.value < 768) return 6
    if (viewportWidth.value < 1280) return 8
    return 10
  }

  if (viewportWidth.value < 768) return 3
  if (viewportWidth.value < 1280) return 4
  return 6
})

const getModeFilterLabel = (definition: FavoriteModeFilterDefinition) => {
  if (definition.functionMode === 'video') return t('nav.videoMode')
  if (definition.functionMode === 'basic') {
    return `${t('favorites.manager.card.functionMode.basic')}-${t(`favorites.manager.card.optimizationMode.${definition.optimizationMode}`)}`
  }

  if (definition.functionMode === 'context') {
    const contextModeLabel = definition.optimizationMode === 'system'
      ? t('contextMode.optimizationMode.message')
      : t('contextMode.optimizationMode.variable')
    return `${t('favorites.manager.card.functionMode.context')}-${contextModeLabel}`
  }

  return `${t('favorites.manager.card.functionMode.image')}-${t(`favorites.manager.card.imageSubMode.${definition.imageSubMode}`)}`
}

const favoriteMatchesModeFilter = (favorite: FavoritePrompt, filter: FavoriteModeFilterKey) => {
  if (filter === 'all') return true

  const definition = favoriteModeFilterDefinitions.find((item) => item.value === filter)
  if (!definition) return true

  if (normalizeFavoriteFunctionMode(favorite.functionMode) !== definition.functionMode) return false

  if (definition.functionMode === 'video') return true

  if (definition.functionMode === 'image') {
    return favorite.imageSubMode === definition.imageSubMode
  }

  return favorite.optimizationMode === definition.optimizationMode
}

const favoriteMatchesCategoryFilter = (favorite: FavoritePrompt) => {
  const categoryIds = selectedCategoryIds.value
  if (!categoryIds) return true

  return !!favorite.category && categoryIds.has(favorite.category)
}

const favoriteMatchesSearchFilter = (favorite: FavoritePrompt) => {
  if (!searchKeyword.value) return true

  const keyword = searchKeyword.value.toLowerCase()
  return favorite.title.toLowerCase().includes(keyword)
    || favorite.content.toLowerCase().includes(keyword)
    || (favorite.description?.toLowerCase().includes(keyword) ?? false)
}

const baseFilteredFavorites = computed(() => favorites.value.filter((favorite) =>
  favoriteMatchesModeFilter(favorite, selectedModeFilter.value)
  && favoriteMatchesCategoryFilter(favorite)
  && favoriteMatchesSearchFilter(favorite),
))

const filteredFavorites = computed(() => {
  if (selectedTags.value.length === 0) {
    return baseFilteredFavorites.value
  }

  return baseFilteredFavorites.value.filter((favorite) =>
    selectedTags.value.every((tag) => favorite.tags.includes(tag)),
  )
})

const modeFilterOptions = computed(() => {
  const allOption = {
    value: 'all' as FavoriteModeFilterKey,
    label: t('favorites.manager.allModes'),
    count: favorites.value.length,
  }

  const options = favoriteModeFilterDefinitions.map((definition) => ({
    value: definition.value,
    label: getModeFilterLabel(definition),
    count: favorites.value.filter((favorite) => favoriteMatchesModeFilter(favorite, definition.value)).length,
  }))

  return [allOption, ...options]
})

const visibleModeFilterOptions = computed(() =>
  modeFilterOptions.value.filter((option) =>
    option.value === 'all'
    || option.count > 0
    || option.value === selectedModeFilter.value,
  ),
)

const popularTagFilters = computed(() => {
  const tagCountMap = new Map<string, number>()

  baseFilteredFavorites.value.forEach((favorite) => {
    favorite.tags.forEach((tag) => {
      tagCountMap.set(tag, (tagCountMap.get(tag) || 0) + 1)
    })
  })

  return Array.from(tagCountMap.entries())
    .sort(([tagA, countA], [tagB, countB]) => countB - countA || tagA.localeCompare(tagB))
    .slice(0, 10)
    .map(([tag, count]) => ({
      label: tag,
      value: tag,
      count,
    }))
})

const categoryChildrenByParent = computed(() => {
  const map = new Map<string, FavoriteCategory[]>()
  categories.value.forEach((category) => {
    if (!category.parentId) return

    const siblings = map.get(category.parentId) || []
    siblings.push(category)
    map.set(category.parentId, siblings)
  })
  return map
})

const selectedCategoryIds = computed(() => {
  if (!selectedCategory.value) return null
  return new Set(getCategoryWithDescendants(selectedCategory.value))
})

const pageCount = computed(() => Math.max(1, Math.ceil(filteredFavorites.value.length / pageSize.value)))

const paginatedFavorites = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return filteredFavorites.value.slice(start, start + pageSize.value)
})

const paginatedFavoriteIdSignature = computed(() => paginatedFavorites.value.map((favorite) => favorite.id).join('|'))

const showPagination = computed(() => filteredFavorites.value.length > pageSize.value)

const tagOptions = computed(() => {
  const allTags = new Set<string>()
  favorites.value.forEach((favorite) => {
    favorite.tags.forEach((tag) => allTags.add(tag))
  })
  return Array.from(allTags)
    .sort()
    .map((tag) => ({
      label: tag,
      value: tag,
    }))
})

const actionMenuOptions = computed(() => [
  ...(isMobile.value ? [{ label: t('favorites.manager.import'), key: 'import', icon: () => h(NIcon, null, { default: () => h(Upload) }) }] : []),
  {
    label: () => h('span', { 'data-testid': 'favorites-manager-action-manage-tags' }, t('favorites.manager.actions.manageTags')),
    key: 'manageTags',
    icon: () => h(NIcon, null, { default: () => h(Tags) }),
  },
  {
    label: () => h('span', { 'data-testid': 'favorites-manager-action-manage-categories' }, t('favorites.manager.actions.manageCategories')),
    key: 'manageCategories',
    icon: () => h(NIcon, null, { default: () => h(Folder) }),
  },
  {
    type: 'divider',
  },
  {
    label: () => h('span', { 'data-testid': 'favorites-manager-action-export' }, t('favorites.manager.actions.export')),
    key: 'export',
    icon: () => h(NIcon, null, { default: () => h(Download) }),
  },
  {
    type: 'divider',
  },
  {
    label: () => h('span', { 'data-testid': 'favorites-manager-action-clear' }, t('favorites.manager.actions.clear')),
    key: 'clear',
    icon: () => h(NIcon, null, { default: () => h(Trash) }),
  },
])

const assetPanelFavorite = computed(() => {
  if (workspaceMode.value === 'edit') {
    return taskFavorite.value
  }
  if (workspaceMode.value === 'detail') {
    return selectedFavorite.value
  }
  return null
})

const syncSelectionWithCurrentView = () => {
  if (!props.active) return

  if (currentPage.value > pageCount.value) {
    currentPage.value = pageCount.value
    return
  }

  if (filteredFavorites.value.length === 0) {
    if (workspaceMode.value === 'detail') {
      selectedFavorite.value = null
      assetPanelVisible.value = false
    }
    return
  }

  if (workspaceMode.value !== 'detail') {
    return
  }

  const selectedId = selectedFavorite.value?.id
  const selectedInFiltered = selectedId
    ? filteredFavorites.value.some((favorite) => favorite.id === selectedId)
    : false
  const selectedInPage = selectedId
    ? paginatedFavorites.value.some((favorite) => favorite.id === selectedId)
    : false

  if (!selectedInFiltered) {
    selectedFavorite.value = null
    if (workspaceMode.value === 'detail') {
      assetPanelVisible.value = false
    }
    return
  }

  if (selectedInPage) {
    selectedFavorite.value = paginatedFavorites.value.find((favorite) => favorite.id === selectedId) || selectedFavorite.value
  }
}

watch(
  () => [
    paginatedFavoriteIdSignature.value,
    filteredFavorites.value.length,
    currentPage.value,
    isMobile.value,
    props.active,
    workspaceMode.value,
  ],
  () => {
    syncSelectionWithCurrentView()
  },
)

watch(
  () => props.initialModeFilter,
  (value) => {
    selectedModeFilter.value = isFavoriteModeFilterKey(value) ? value : 'all'
    currentPage.value = 1
  },
  { immediate: true },
)

watch(
  () => props.active,
  (active) => {
    if (!active) {
      assetPanelVisible.value = false
      workspaceMode.value = 'detail'
      taskFavorite.value = null
      return
    }

    if (!isMobile.value) {
      syncSelectionWithCurrentView()
    }
  },
  { immediate: true },
)

watch(
  () => props.active,
  async (active) => {
    if (!active || !services?.value?.favoriteManager) return

    await Promise.all([loadFavorites(), loadCategories()])
    if (!isMobile.value) {
      syncSelectionWithCurrentView()
    }
  },
  { immediate: false },
)

const getCategoryWithDescendants = (categoryId: string): string[] => {
  if (!categoryId) return []

  const result: string[] = [categoryId]
  const findChildren = (parentId: string) => {
    const children = categoryChildrenByParent.value.get(parentId) || []
    children.forEach((child) => {
      result.push(child.id)
      findChildren(child.id)
    })
  }

  findChildren(categoryId)
  return result
}

const buildErrorMessage = (summary: string, error: unknown) => {
  const fallback = t('common.error')
  const detail = getI18nErrorMessage(error, fallback)
  return detail === fallback ? summary : `${summary}: ${detail}`
}

const tryCopyToClipboard = async (text: string, successMessage: string) => {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
    message.success(successMessage)
    return true
  } catch (error) {
    console.error('[FavoriteManager] Failed to copy favorite content:', error)
    message.error(t('favorites.manager.actions.copyFailed'))
    return false
  }
}

const openPanel = (mode: WorkspaceMode, favorite?: FavoritePrompt | null) => {
  workspaceMode.value = mode

  if (mode === 'detail') {
    taskFavorite.value = null
    if (favorite) {
      selectedFavorite.value = favorite
    }
  } else if (mode === 'edit') {
    taskFavorite.value = favorite || selectedFavorite.value
    if (favorite) {
      selectedFavorite.value = favorite
    }
  } else {
    taskFavorite.value = null
  }

  assetPanelVisible.value = mode !== 'detail' || Boolean(selectedFavorite.value)
}

const handleCategoryUpdated = async () => {
  await Promise.all([loadCategories(), loadFavorites()])
  if (selectedCategory.value && !categories.value.some((cat) => cat.id === selectedCategory.value)) {
    selectedCategory.value = ''
    handleFilterChange()
  }
}

const handleCreateFavorite = () => {
  openPanel('create')
}

const openImportPanel = () => {
  openPanel('import')
}

const handleEditorSaved = async (favoriteId: string) => {
  await Promise.all([loadFavorites(), loadCategories()])
  dispatchFavoriteUpdatedEvent(favoriteId)
  const updatedFavorite = favorites.value.find((favorite) => favorite.id === favoriteId) || null
  selectedFavorite.value = updatedFavorite
  workspaceMode.value = 'detail'
  taskFavorite.value = null
  assetPanelVisible.value = Boolean(updatedFavorite)
}

const handleImportCompleted = async () => {
  await Promise.all([loadFavorites(), loadCategories()])
  dispatchFavoriteUpdatedEvent('import')

  if (!selectedFavorite.value && filteredFavorites.value.length > 0) {
    selectedFavorite.value = filteredFavorites.value[0]
  }

  workspaceMode.value = 'detail'
  taskFavorite.value = null
  assetPanelVisible.value = false
}

const handleSelectFavorite = (favorite: FavoritePrompt) => openPanel('detail', favorite)

const handleFavoriteDetailUpdated = async (favoriteId: string) => {
  await loadFavorites()
  const updatedFavorite = favorites.value.find((favorite) => favorite.id === favoriteId) || null
  if (updatedFavorite) {
    selectedFavorite.value = updatedFavorite
    taskFavorite.value = workspaceMode.value === 'edit' ? updatedFavorite : taskFavorite.value
  }
}

const handleExternalFavoriteUpdated = (event: Event) => {
  if (!props.active) return

  const detail = getFavoriteUpdatedEventDetail(event)
  if (!detail) return

  void loadFavorites()
}

const handleEditFavorite = (favorite: FavoritePrompt) => {
  openPanel('edit', favorite)
}

const bumpUseCountLocally = (id: string) => {
  const index = favorites.value.findIndex((favorite) => favorite.id === id)
  if (index !== -1) {
    const updated = {
      ...favorites.value[index],
      useCount: favorites.value[index].useCount + 1,
      updatedAt: Date.now(),
    }
    favorites.value.splice(index, 1, updated)

    if (selectedFavorite.value?.id === id) {
      selectedFavorite.value = updated
    }

    if (taskFavorite.value?.id === id) {
      taskFavorite.value = updated
    }
  }
}

const loadFavorites = async () => {
  const servicesValue = services?.value
  if (!servicesValue?.favoriteManager) {
    console.warn(t('favorites.manager.messages.managerNotInitialized'))
    return
  }

  try {
    const data = await servicesValue.favoriteManager.getFavorites()
    favorites.value = data

    if (selectedFavorite.value) {
      selectedFavorite.value = data.find((item) => item.id === selectedFavorite.value?.id) || null
    }

    if (taskFavorite.value) {
      taskFavorite.value = data.find((item) => item.id === taskFavorite.value?.id) || null
    }
  } catch (error) {
    console.error('[FavoriteManager] Failed to load favorites:', error)
    message.error(buildErrorMessage(t('favorites.manager.messages.loadFailed'), error))
  }
}

const loadCategories = async () => {
  const servicesValue = services?.value
  if (!servicesValue?.favoriteManager) {
    console.warn(t('favorites.manager.messages.managerNotInitialized'))
    return
  }

  try {
    categories.value = await servicesValue.favoriteManager.getCategories()
  } catch (error) {
    console.error('[FavoriteManager] Failed to load categories:', error)
    message.error(buildErrorMessage(t('favorites.manager.messages.loadCategoryFailed'), error))
  }
}

const getCategoryById = (id?: string): FavoriteCategory | undefined => {
  if (!id) return undefined
  return categories.value.find((category) => category.id === id)
}

const handleFilterChange = () => {
  currentPage.value = 1
}

const handleModeFilterChange = (value: FavoriteModeFilterKey) => {
  selectedModeFilter.value = value
  handleFilterChange()
}

const handlePopularTagToggle = (tag: string) => {
  selectedTags.value = selectedTags.value.includes(tag)
    ? selectedTags.value.filter((selectedTag) => selectedTag !== tag)
    : [...selectedTags.value, tag]
  handleFilterChange()
}

const handleSearch = () => {
  currentPage.value = 1
}

const handleCopyFavorite = async (favorite: FavoritePrompt) => {
  const copied = await tryCopyToClipboard(favorite.content, t('favorites.manager.actions.copySuccess'))
  if (!copied) return

  await incrementFavoriteUseCount(favorite.id)
}

const handleShareFavorite = (favorite: FavoritePrompt) => {
  shareExportFavorite.value = favorite
  shareExportVisible.value = true
}

const incrementFavoriteUseCount = async (id: string) => {
  const servicesValue = services?.value
  if (servicesValue?.favoriteManager) {
    await servicesValue.favoriteManager.incrementUseCount(id)
  }
  bumpUseCountLocally(id)
}

const handleDeleteFavorite = async (favorite: FavoritePrompt) => {
  const deletingOpenFavorite = selectedFavorite.value?.id === favorite.id || taskFavorite.value?.id === favorite.id
  const confirmed = await confirmDialog.warning({
    title: t('common.warning'),
    content: t('favorites.manager.actions.deleteConfirm', { title: favorite.title }),
    positiveText: t('common.confirm'),
    negativeText: t('common.cancel'),
  })

  if (!confirmed) return

  try {
    const servicesValue = services?.value
    if (servicesValue?.favoriteManager) {
      await servicesValue.favoriteManager.deleteFavorite(favorite.id)
      dispatchFavoriteUpdatedEvent(favorite.id)
      message.success(t('favorites.manager.actions.deleteSuccess'))
      await loadFavorites()
    } else {
      message.warning(t('favorites.manager.messages.unavailable'))
    }
  } catch (error) {
    message.error(buildErrorMessage(t('favorites.manager.actions.deleteFailed'), error))
  }

  if (selectedFavorite.value?.id === favorite.id) {
    selectedFavorite.value = null
  }

  if (taskFavorite.value?.id === favorite.id) {
    taskFavorite.value = null
    workspaceMode.value = 'detail'
  }

  if (deletingOpenFavorite) {
    assetPanelVisible.value = false
    workspaceMode.value = 'detail'
    taskFavorite.value = null
  }
}

const handleUseFavorite = async (
  favorite: FavoritePrompt,
  options?: { applyExample?: boolean; exampleId?: string; exampleIndex?: number },
) => {
  let used = true

  try {
    if (props.useFavorite) {
      used = await props.useFavorite(favorite, options)
    } else {
      emit('use-favorite', favorite, options)
    }
  } catch (error) {
    console.error('[FavoriteManager] Failed to use favorite:', error)
    return
  }

  if (!used) return

  try {
    await incrementFavoriteUseCount(favorite.id)
  } catch (error) {
    console.error('[FavoriteManager] Failed to increment favorite usage count:', error)
  }
}

const handleActionMenuSelect = async (key: string) => {
  switch (key) {
    case 'import':
      openImportPanel()
      break
    case 'manageTags':
      tagManagerVisible.value = true
      break
    case 'manageCategories':
      categoryManagerVisible.value = true
      break
    case 'export':
      handleExportFavorites()
      break
    case 'clear': {
      const confirmed = await confirmDialog.warning({
        title: t('common.warning'),
        content: t('favorites.manager.actions.clearConfirm'),
        positiveText: t('common.confirm'),
        negativeText: t('common.cancel'),
      })

      if (!confirmed) {
        break
      }

      try {
        const servicesValue = services?.value
        if (servicesValue?.favoriteManager) {
          const allIds = favorites.value.map((favorite) => favorite.id)
          await servicesValue.favoriteManager.deleteFavorites(allIds)
          dispatchFavoriteUpdatedEvent('clear')
          message.success(t('favorites.manager.actions.clearSuccess'))
          await loadFavorites()
        } else {
          message.warning(t('favorites.manager.messages.unavailable'))
        }
      } catch (error) {
        message.error(buildErrorMessage(t('favorites.manager.actions.clearFailed'), error))
      }
      break
    }
  }
}

const handleExportFavorites = async () => {
  try {
    const servicesValue = services?.value
    if (servicesValue?.favoriteManager) {
      const exportPackage = await createFavoriteResourcePackage({
        favoriteManager: servicesValue.favoriteManager,
        imageStorageServices: [
          servicesValue.favoriteImageStorageService,
          servicesValue.imageStorageService,
        ],
      })
      const url = URL.createObjectURL(exportPackage.blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `favorites_${new Date().toISOString().split('T')[0]}.po-favorites.zip`
      anchor.click()
      URL.revokeObjectURL(url)

      if (exportPackage.missingResourceIds.length > 0) {
        message.warning(t('favorites.manager.actions.exportPartialSuccess', {
          count: exportPackage.missingResourceIds.length,
        }))
      } else {
        message.success(t('favorites.manager.actions.exportSuccess'))
      }
    } else {
      message.warning(t('favorites.manager.messages.unavailable'))
    }
  } catch (error) {
    message.error(buildErrorMessage(t('favorites.manager.actions.exportFailed'), error))
  }
}

const updateViewportWidth = () => {
  if (typeof window !== 'undefined') {
    viewportWidth.value = window.innerWidth
  }
}

const debouncedViewportUpdate = useDebounceFn(updateViewportWidth, 120)

onMounted(() => {
  updateViewportWidth()
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', debouncedViewportUpdate)
    window.addEventListener(FAVORITE_UPDATED_EVENT, handleExternalFavoriteUpdated)
  }
})

watch(
  () => services?.value?.favoriteManager,
  async (manager) => {
    if (!manager || manager === ensuredDefaultCategoryManager) return

    try {
      await ensureDefaultCategoriesForManager(manager)
      await Promise.all([loadFavorites(), loadCategories()])
    } catch (error) {
      console.warn('[FavoriteLibraryWorkspace] Failed to initialize favorite manager:', error)
    }
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', debouncedViewportUpdate)
    window.removeEventListener(FAVORITE_UPDATED_EVENT, handleExternalFavoriteUpdated)
  }
})
</script>

<style scoped>
.favorites-manager-shell {
  display: flex;
  height: min(90vh, 920px);
  min-height: 620px;
  flex-direction: column;
  gap: 18px;
  overflow: hidden;
  padding: 20px;
}

.favorites-manager-shell--page {
  height: 100%;
  min-height: 0;
  padding: 0;
}

.favorites-manager-toolbar {
  display: grid;
  flex: 0 0 auto;
  gap: var(--ui-space-2);
  min-width: 0;
}

.favorites-manager-shell:not(.favorites-manager-shell--compact) .favorites-manager-toolbar {
  padding: var(--ui-space-2);
  background: var(--ui-surface-subtle);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-lg);
}

.favorites-manager-toolbar-row,
.favorites-manager-actions,
.favorites-manager-mode-filter,
.favorites-manager-tag-cloud {
  display: flex;
  align-items: center;
  gap: var(--ui-space-2);
  min-width: 0;
}

.favorites-manager-search {
  flex: 1 1 15rem;
  min-width: 0;
}

.favorites-manager-filters {
  display: grid;
  flex: 1 1 18rem;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ui-space-2);
  min-width: 0;
}

.favorites-manager-actions,
.favorites-manager-toolbar-leading {
  flex: none;
}

.favorites-manager-toolbar-row--discovery {
  overflow-x: auto;
  scrollbar-width: thin;
}

.favorites-manager-mode-filter,
.favorites-manager-tag-cloud {
  flex: none;
  gap: var(--ui-space-1);
}

.favorites-manager-tag-cloud-label {
  white-space: nowrap;
}

.favorites-manager-filter-pill {
  display: inline-flex;
  align-items: center;
  gap: var(--ui-space-1);
  padding: 2px 8px;
  border: 1px solid transparent;
  border-radius: var(--ui-radius-md);
  background: transparent;
  color: var(--ui-text-2);
  font: inherit;
  font-size: var(--ui-text-xs);
  white-space: nowrap;
  cursor: pointer;
}

.favorites-manager-filter-pill:hover,
.favorites-manager-filter-pill[aria-pressed="true"] {
  background: var(--ui-accent-soft);
  border-color: var(--ui-accent-border);
  color: var(--ui-accent);
}

.favorites-manager-filter-pill:focus-visible {
  outline: 2px solid var(--ui-accent);
  outline-offset: -2px;
}

.favorites-manager-filter-pill:disabled {
  opacity: 0.5;
  cursor: default;
}

.favorites-manager-filter-count {
  font-variant-numeric: tabular-nums;
}

.favorites-manager-workspace {
  display: block;
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.favorites-manager-workspace--mobile {
  display: block;
}

.favorites-manager-pane {
  display: flex;
  overflow: hidden;
  min-height: 0;
  flex-direction: column;
}

.favorites-manager-shell:not(.favorites-manager-shell--compact) .favorites-manager-pane.n-card {
  background: var(--ui-surface);
  border-color: var(--ui-border);
  border-radius: var(--ui-radius-lg);
}

.favorites-manager-shell:not(.favorites-manager-shell--compact) .favorites-manager-pane :deep(.n-card-content) {
  border-top-color: var(--ui-divider);
}

.favorites-manager-shell:not(.favorites-manager-shell--compact) .favorites-manager-pane :deep(.favorite-workspace-list-item) {
  background: var(--ui-surface);
  border-color: var(--ui-border);
  border-radius: var(--ui-radius-lg);
}

.favorites-manager-shell:not(.favorites-manager-shell--compact) .favorites-manager-pane :deep(.favorite-workspace-list-item:hover) {
  background: var(--ui-surface-subtle);
  border-color: var(--ui-border-strong);
}

.favorites-manager-shell:not(.favorites-manager-shell--compact) .favorites-manager-pane :deep(.favorite-workspace-list-item.is-selected) {
  background: var(--ui-surface-active);
  border-color: var(--ui-border-strong);
}

.favorites-manager-pane--list,
.favorites-manager-pane--detail {
  height: 100%;
}

.favorites-manager-pane--library {
  width: 100%;
}

.favorites-manager-pane :deep(.n-card-header),
.favorites-manager-pane :deep(.n-card__header) {
  flex: 0 0 auto;
}

.favorites-manager-pane :deep(.n-card-content),
.favorites-manager-pane :deep(.n-card__content) {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  flex-direction: column;
  overflow: hidden;
}

.favorites-manager-pane-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.favorites-manager-pane :deep(.favorites-manager-scroll) {
  flex: 1 1 auto;
  height: auto;
  min-height: 0;
}

.favorites-manager-list {
  min-height: 0;
}

.favorites-manager-grid {
  display: grid;
  min-height: 0;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  grid-auto-rows: 184px;
  gap: 12px;
  align-items: stretch;
}

.favorites-manager-empty {
  display: flex;
  height: 100%;
  min-height: 320px;
  align-items: center;
  justify-content: center;
}

.favorites-manager-pagination {
  display: flex;
  justify-content: center;
  padding-top: 4px;
}

@media (max-width: 1023px) {
  .favorites-manager-shell--compact {
    height: 100%;
    min-height: 0;
    gap: 10px;
    padding: 10px;
  }

  .favorites-manager-toolbar-row--primary {
    flex-wrap: wrap;
  }

  .favorites-manager-search {
    flex: 1 1 100%;
  }

  .favorites-manager-filters {
    order: 1;
    flex-basis: 100%;
  }

  .favorites-manager-actions {
    flex-wrap: wrap;
  }

  .favorites-manager-pane-header {
    font-size: var(--ui-text-xs);
  }

  .favorites-manager-grid {
    grid-template-columns: minmax(0, 1fr);
    grid-auto-rows: auto;
    gap: 8px;
  }

  .favorites-manager-empty {
    min-height: 160px;
  }

  .favorites-manager-shell--compact.favorites-manager-shell--page {
    height: auto;
    overflow: visible;
    padding: 0;
  }

  .favorites-manager-shell--page .favorites-manager-workspace {
    flex: none;
    overflow: visible;
  }

  .favorites-manager-shell--page .favorites-manager-pane--list {
    height: auto;
  }
}
</style>
