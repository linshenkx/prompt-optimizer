<template>
  <aside class="provider-list" :class="{ 'provider-list--compact': isCompact }" data-testid="provider-connection-list">
    <div class="provider-list-toolbar">
      <NInput
        v-model:value="searchQuery"
        size="small"
        clearable
        :placeholder="t('modelManager.providerModels.searchPlaceholder')"
        data-testid="provider-search-input"
      >
        <template #prefix>
          <Search :size="13" />
        </template>
      </NInput>
      <div
        class="filter-pills"
        :style="{ gridTemplateColumns: `repeat(${modalityFilterOptions.length}, minmax(0, 1fr))` }"
        role="tablist"
      >
        <button
          v-for="opt in modalityFilterOptions"
          :key="opt.value"
          type="button"
          role="tab"
          :aria-selected="modalityFilter === opt.value"
          class="filter-pill"
          :class="{ 'filter-pill--active': modalityFilter === opt.value }"
          :data-testid="`filter-modality-${opt.value}`"
          @click="selectModalityFilter(opt.value)"
        >
          {{ opt.label }}
        </button>
      </div>
    </div>

    <div class="provider-list-scroll">
      <div class="provider-section-label">
        <div class="section-label-left">
          <span>{{ t('modelManager.providerModels.configuredSection') }}</span>
          <span class="section-count">{{ filteredConnections.length }}</span>
        </div>
        <div class="status-inline-tabs" role="tablist">
          <button
            v-for="opt in filterOptions"
            :key="opt.value"
            type="button"
            role="tab"
            :aria-selected="statusFilter === opt.value"
            class="status-inline-tab"
            :class="{ 'status-inline-tab--active': statusFilter === opt.value }"
            :data-testid="`filter-status-${opt.value}`"
            @click="statusFilter = opt.value"
          >
            {{ opt.label }}
          </button>
        </div>
      </div>

      <div v-if="filteredConnections.length === 0" class="provider-empty-hint">
        {{ t('modelManager.providerModels.emptyList') }}
      </div>

      <div v-else class="provider-items">
        <button
          v-for="conn in filteredConnections"
          :key="conn.id"
          type="button"
          class="provider-row"
          :class="{
            'provider-row--selected': conn.id === selectedId,
            'provider-row--disabled': !conn.enabled,
          }"
          :data-testid="`provider-item-${conn.id}`"
          @click="emit('select', conn.id)"
        >
          <ProviderBrandIcon
            :family-id="conn.familyId"
            :local-service-kind="conn.capabilities.text?.meta?.localServiceKind"
            size="md"
          />

          <div class="provider-row-main">
            <div class="provider-row-top">
              <span class="provider-row-name" :title="conn.name">{{ conn.name }}</span>
              <span
                v-if="testingConnectionIds?.has(conn.id)"
                class="provider-status-dot provider-status-dot--testing"
                :title="t('modelManager.providerModels.testingConnection')"
              />
              <span
                v-else
                class="provider-status-dot"
                :class="getStatusDotClass(conn)"
                :title="getStatusDotTitle(conn)"
              />
            </div>
            <div class="provider-row-bottom">
              <span v-if="getRowSubtitle(conn)" class="provider-family-sub">
                {{ getRowSubtitle(conn) }}
              </span>
              <span v-else class="provider-family-sub" />
              <div class="provider-micro-badges">
                <span
                  v-if="!isElectron && hasCorsRestriction(conn)"
                  class="micro-badge micro-badge--warn"
                  :title="t('modelManager.corsRestrictedTag')"
                >
                  CORS
                </span>
                <span
                  v-if="conn.capabilities.text?.enabled && conn.capabilities.text.models.length > 0"
                  class="micro-badge"
                >
                  {{ t('modelManager.providerModels.modalityBadgeText') }}
                </span>
                <span
                  v-if="conn.capabilities.image?.enabled && conn.capabilities.image.models.length > 0"
                  class="micro-badge"
                >
                  {{ t('modelManager.providerModels.modalityBadgeImage') }}
                </span>
                <span
                  v-if="!isExtension && conn.capabilities.video?.enabled && conn.capabilities.video.models.length > 0"
                  class="micro-badge"
                >
                  {{ t('modelManager.providerModels.modalityBadgeVideo') }}
                </span>
              </div>
            </div>
          </div>

          <ChevronRight v-if="isCompact" :size="15" class="provider-row-chevron" />
        </button>
      </div>

      <template v-if="discoveredServices.length > 0">
        <div class="provider-section-label provider-section-label--spaced">
          <span>{{ t('modelManager.providerModels.localSection') }}</span>
          <span class="section-count">{{ discoveredServices.length }}</span>
        </div>
        <div class="provider-local-list">
          <button
            v-for="svc in discoveredServices"
            :key="`${svc.kind}-${svc.baseURL}`"
            type="button"
            class="provider-local-row"
            @click="emit('connectLocal', svc)"
          >
            <ProviderBrandIcon
              :family-id="svc.baseURL === 'chrome-built-in://local' ? 'chrome-built-in' : (svc.kind === 'magpie' ? 'magpie' : svc.kind === 'ollama' ? 'ollama' : 'local-gateway')"
              :local-service-kind="svc.baseURL === 'chrome-built-in://local' ? undefined : svc.kind"
              size="sm"
            />
            <div class="provider-local-info">
              <span class="provider-local-name">{{ svc.name }}</span>
              <span class="provider-local-url">{{ svc.baseURL }}</span>
            </div>
            <span class="provider-local-cta">{{ t('modelManager.providerModels.localConnect') }}</span>
          </button>
        </div>
      </template>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Search } from '@lucide/vue'
import { NInput } from 'naive-ui'
import {
  getProviderFamilySpec,
  isRunningInElectron,
  type LocalServiceResult,
  type ModelModality,
  type ProviderConnection,
  type ProviderFamilyId,
} from '@prompt-optimizer/core'
import ProviderBrandIcon from './ProviderBrandIcon.vue'

const props = defineProps<{
  connections: ProviderConnection[]
  selectedId: string | null
  discoveredServices: LocalServiceResult[]
  testingConnectionIds?: Set<string>
  isCompact: boolean
  isExtension: boolean
  isUntouchedChromePlaceholder: (conn: ProviderConnection) => boolean
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
  (e: 'connectLocal', service: LocalServiceResult): void
  (e: 'modalityFilterChange', modality: 'all' | ModelModality): void
}>()

const { t } = useI18n()
const isElectron = isRunningInElectron()
const searchQuery = ref('')
const statusFilter = ref<'all' | 'enabled' | 'disabled'>('all')
const modalityFilter = ref<'all' | ModelModality>('all')

function selectModalityFilter(value: 'all' | ModelModality) {
  modalityFilter.value = value
  emit('modalityFilterChange', value)
}

const filterOptions = computed(() => [
  { value: 'all' as const, label: t('modelManager.providerModels.filterAll') },
  { value: 'enabled' as const, label: t('modelManager.providerModels.filterEnabled') },
  { value: 'disabled' as const, label: t('modelManager.providerModels.filterDisabled') },
])

const modalityFilterOptions = computed(() => {
  const items: Array<{ value: 'all' | ModelModality; label: string }> = [
    { value: 'all', label: t('modelManager.providerModels.filterAll') },
    { value: 'text', label: t('modelManager.providerModels.modalityText') },
    { value: 'image', label: t('modelManager.providerModels.modalityImage') },
  ]
  if (!props.isExtension) {
    items.push({ value: 'video', label: t('modelManager.providerModels.modalityVideo') })
  }
  return items
})

const visibleConnections = computed(() =>
  props.connections.filter((conn) => conn.id === props.selectedId || !props.isUntouchedChromePlaceholder(conn)),
)

const FAMILY_SORT_ORDER: readonly ProviderFamilyId[] = [
  'chatgpt-subscription',
  'openai',
  'anthropic',
  'gemini',
  'deepseek',
  'grok',
  'dashscope',
  'volcengine-ark',
  'byteplus',
  'minimax',
  'zhipu',
  'xiaomi-mimo-token-plan',
  'openrouter',
  'siliconflow',
  'modelscope',
  'cloudflare',
  'ollama',
  'magpie',
  'chrome-built-in',
  'local-gateway',
  'openai-compatible',
]

function getFamilySortRank(familyId: ProviderFamilyId): number {
  const idx = FAMILY_SORT_ORDER.indexOf(familyId)
  return idx === -1 ? FAMILY_SORT_ORDER.length : idx
}

function getStatusSortRank(conn: ProviderConnection): number {
  if (!conn.enabled) return 2
  return isConnectionConfigured(conn) ? 0 : 1
}

function matchesModalityFilter(conn: ProviderConnection, filter: 'all' | ModelModality): boolean {
  if (filter === 'all') return true
  const cap = conn.capabilities[filter]
  if (cap && cap.models.length > 0) return true
  return getProviderFamilySpec(conn.familyId).supportedModalities.includes(filter)
}

const filteredConnections = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  const matched = visibleConnections.value.filter((conn) => {
    if (statusFilter.value === 'enabled' && !conn.enabled) return false
    if (statusFilter.value === 'disabled' && conn.enabled) return false
    if (!matchesModalityFilter(conn, modalityFilter.value)) return false
    if (!q) return true
    if (conn.name.toLowerCase().includes(q) || conn.familyId.toLowerCase().includes(q)) return true
    for (const mod of ['text', 'image', 'video'] as const) {
      if (conn.capabilities[mod]?.models.some((m) => m.modelId.toLowerCase().includes(q))) {
        return true
      }
    }
    return false
  })

  // Sort by operational readiness tier (ready -> missing key -> disabled),
  // then group same-family instances together in canonical provider order.
  return matched
    .map((conn, index) => ({
      conn,
      index,
      statusRank: getStatusSortRank(conn),
      familyRank: getFamilySortRank(conn.familyId),
    }))
    .sort((a, b) => {
      if (a.statusRank !== b.statusRank) return a.statusRank - b.statusRank
      if (a.familyRank !== b.familyRank) return a.familyRank - b.familyRank
      const byName = a.conn.name.localeCompare(b.conn.name, undefined, { numeric: true, sensitivity: 'base' })
      return byName !== 0 ? byName : a.index - b.index
    })
    .map((entry) => entry.conn)
})

function getFamilyLabel(familyId: ProviderFamilyId): string {
  return getProviderFamilySpec(familyId).name
}

function getRowSubtitle(conn: ProviderConnection): string {
  const parts: string[] = []
  const familyName = getFamilyLabel(conn.familyId)
  if (conn.name.trim().toLowerCase() !== familyName.trim().toLowerCase()) {
    parts.push(familyName)
  }
  if (conn.region === 'cn') parts.push('CN')
  else if (conn.region === 'intl') parts.push('Global')
  return parts.join(' · ')
}

function isConnectionConfigured(conn: ProviderConnection): boolean {
  const spec = getProviderFamilySpec(conn.familyId)
  if (!spec.requiresApiKey) return true
  if (conn.auth.apiKey?.trim()) return true
  return (['text', 'image', 'video'] as const).some(
    (m) => Boolean(conn.capabilities[m]?.override?.apiKey?.trim()),
  )
}

function hasCorsRestriction(conn: ProviderConnection): boolean {
  const spec = getProviderFamilySpec(conn.familyId)
  if (!spec.corsRestricted) return false
  return (['text', 'image', 'video'] as const).some(
    (m) => Boolean(spec.corsRestricted?.[m] && conn.capabilities[m]?.enabled),
  )
}

function getStatusDotClass(conn: ProviderConnection): string {
  if (!conn.enabled) return 'provider-status-dot--off'
  return isConnectionConfigured(conn) ? 'provider-status-dot--ready' : 'provider-status-dot--warn'
}

function getStatusDotTitle(conn: ProviderConnection): string {
  if (!conn.enabled) return t('modelManager.disabled')
  return isConnectionConfigured(conn) ? t('modelManager.enabled') : t('video.keySource.none')
}
</script>

<style scoped>
.provider-list {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  border-right: 1px solid var(--ui-border);
  background: var(--ui-surface-subtle);
}
.provider-list--compact {
  border-right: none;
  background: var(--ui-surface);
}
.provider-list-toolbar {
  padding: 12px 12px 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-bottom: 1px solid var(--ui-divider);
}
.filter-pills {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 2px;
  padding: 2px;
  border-radius: var(--ui-radius-sm);
  background: var(--ui-surface-well);
}
.filter-pill {
  border: none;
  background: transparent;
  color: var(--ui-text-2);
  font-size: 11px;
  font-weight: 500;
  padding: 4px 4px;
  border-radius: calc(var(--ui-radius-sm) - 2px);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  transition: background-color 140ms var(--ui-ease), color 140ms var(--ui-ease);
}
.filter-pill:hover {
  color: var(--ui-text-1);
}
.filter-pill--active {
  background: var(--ui-surface);
  color: var(--ui-text-1);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}
.provider-list-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px 8px;
}
.provider-section-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--ui-text-3);
  padding: 2px 6px 6px;
}
.section-label-left {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  white-space: nowrap;
}
.status-inline-tabs {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}
.status-inline-tab {
  border: none;
  background: transparent;
  color: var(--ui-text-3);
  font-size: 11px;
  font-weight: 500;
  padding: 1px 5px;
  border-radius: var(--ui-radius-xs);
  cursor: pointer;
  transition: background-color 140ms var(--ui-ease), color 140ms var(--ui-ease);
}
.status-inline-tab:hover {
  color: var(--ui-text-1);
}
.status-inline-tab--active {
  background: var(--ui-surface-well);
  color: var(--ui-text-1);
}
.provider-section-label--spaced {
  margin-top: 14px;
}
.section-count {
  font-variant-numeric: tabular-nums;
}
.provider-empty-hint {
  font-size: 12px;
  color: var(--ui-text-3);
  padding: 20px 10px;
  text-align: center;
  line-height: 1.5;
}
.provider-items {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.provider-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 10px;
  border-radius: var(--ui-radius-md);
  border: 1px solid transparent;
  background: transparent;
  color: var(--ui-text-1);
  text-align: left;
  cursor: pointer;
  transition: background-color 140ms var(--ui-ease), border-color 140ms var(--ui-ease);
}
.provider-row:hover {
  background: var(--ui-surface-hover);
}
.provider-row--selected {
  background: var(--ui-surface);
  border-color: var(--ui-primary-border);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.06);
}
.provider-row--disabled {
  opacity: 0.68;
}
.provider-row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.provider-row-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.provider-row-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.provider-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}
.provider-status-dot--ready {
  background: #2e9e5b;
}
.provider-status-dot--warn {
  background: #e59326;
}
.provider-status-dot--off {
  background: var(--ui-border-strong);
}
.provider-status-dot--testing {
  background: var(--ui-accent);
  animation: status-pulse 1.1s ease-in-out infinite;
}
@keyframes status-pulse {
  0%, 100% { opacity: 1; transform: scale(1); }
  50% { opacity: 0.4; transform: scale(0.8); }
}
.provider-row-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.provider-family-sub {
  font-size: 11px;
  color: var(--ui-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.provider-micro-badges {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-shrink: 0;
}
.micro-badge {
  font-size: 10px;
  line-height: 15px;
  padding: 0 5px;
  border-radius: var(--ui-radius-xs);
  background: var(--ui-surface-well);
  color: var(--ui-text-2);
  font-weight: 500;
}
.micro-badge--warn {
  color: #b45309;
  background: rgba(245, 158, 11, 0.14);
}
.provider-row-chevron {
  color: var(--ui-text-3);
  flex-shrink: 0;
}
.provider-local-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.provider-local-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 7px 9px;
  border-radius: var(--ui-radius-md);
  border: 1px dashed var(--ui-border);
  background: var(--ui-surface);
  text-align: left;
  cursor: pointer;
  transition: border-color 140ms var(--ui-ease);
}
.provider-local-row:hover {
  border-color: var(--ui-primary-border);
}
.provider-local-info {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.provider-local-name {
  font-size: 12px;
  font-weight: 500;
  color: var(--ui-text-1);
}
.provider-local-url {
  font-size: 10px;
  font-family: var(--ui-font-mono);
  color: var(--ui-text-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.provider-local-cta {
  font-size: 11px;
  font-weight: 500;
  color: var(--ui-accent);
  flex-shrink: 0;
}
</style>
