<template>
  <div class="provider-list" :class="{ 'provider-list--compact': isCompact }" data-testid="provider-connection-list">
    <div class="provider-list-toolbar">
      <NInput
        v-model:value="searchQuery"
        size="small"
        clearable
        :placeholder="t('modelManager.providerModels.searchPlaceholder')"
        data-testid="provider-search-input"
      >
        <template #prefix>
          <Search :size="14" />
        </template>
      </NInput>
      <NRadioGroup v-model:value="statusFilter" size="small" class="provider-filter-group">
        <NRadioButton value="all">{{ t('modelManager.providerModels.filterAll') }}</NRadioButton>
        <NRadioButton value="enabled">{{ t('modelManager.providerModels.filterEnabled') }}</NRadioButton>
        <NRadioButton value="disabled">{{ t('modelManager.providerModels.filterDisabled') }}</NRadioButton>
      </NRadioGroup>
    </div>

    <div class="provider-list-scroll">
      <div class="provider-section-label">{{ t('modelManager.providerModels.configuredSection') }}</div>

      <div v-if="filteredConnections.length === 0" class="provider-empty-hint">
        {{ t('modelManager.providerModels.emptyList') }}
      </div>

      <div v-else class="provider-cards">
        <div
          v-for="conn in filteredConnections"
          :key="conn.id"
          class="provider-row"
          :class="{ 'provider-row--selected': conn.id === selectedId }"
          :data-testid="`provider-item-${conn.id}`"
          @click="emit('select', conn.id)"
        >
          <div class="provider-row-main">
            <div class="provider-row-title-line">
              <ModelConnectionStatus :enabled="conn.enabled" :configured="isConnectionConfigured(conn)" />
              <span class="provider-row-name">{{ conn.name }}</span>
              <NTag v-if="conn.region === 'cn'" size="tiny" :bordered="false" round>CN</NTag>
              <NTag v-else-if="conn.region === 'intl'" size="tiny" :bordered="false" round>Global</NTag>
            </div>
            <div class="provider-row-meta">
              <span class="provider-family-text">{{ getFamilyLabel(conn.familyId) }}</span>
              <div class="provider-modality-badges">
                <NTag
                  v-if="conn.capabilities.text?.enabled && conn.capabilities.text.models.length > 0"
                  size="tiny"
                  type="info"
                  :bordered="false"
                >
                  {{ t('modelManager.providerModels.modalityBadgeText') }}
                </NTag>
                <NTag
                  v-if="conn.capabilities.image?.enabled && conn.capabilities.image.models.length > 0"
                  size="tiny"
                  type="success"
                  :bordered="false"
                >
                  {{ t('modelManager.providerModels.modalityBadgeImage') }}
                </NTag>
                <NTag
                  v-if="!isExtension && conn.capabilities.video?.enabled && conn.capabilities.video.models.length > 0"
                  size="tiny"
                  type="warning"
                  :bordered="false"
                >
                  {{ t('modelManager.providerModels.modalityBadgeVideo') }}
                </NTag>
              </div>
            </div>
          </div>
          <div class="provider-row-actions" @click.stop>
            <NSwitch
              size="small"
              :value="conn.enabled"
              @update:value="(val) => emit('toggle', conn.id, val)"
            />
            <ChevronRight v-if="isCompact" :size="16" class="provider-row-chevron" />
          </div>
        </div>
      </div>

      <template v-if="discoveredServices.length > 0">
        <div class="provider-section-label provider-section-label--spaced">
          {{ t('modelManager.providerModels.localSection') }}
        </div>
        <div class="provider-local-list">
          <div
            v-for="svc in discoveredServices"
            :key="`${svc.kind}-${svc.baseURL}`"
            class="provider-local-chip"
            @click="emit('connectLocal', svc)"
          >
            <div class="provider-local-info">
              <span class="provider-local-name">{{ svc.name }}</span>
              <span class="provider-local-url">{{ svc.baseURL }}</span>
            </div>
            <NButton size="tiny" secondary type="primary">
              {{ t('modelManager.providerModels.localConnect') }}
            </NButton>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, Search } from '@lucide/vue'
import { NButton, NInput, NRadioButton, NRadioGroup, NSwitch, NTag } from 'naive-ui'
import {
  getProviderFamilySpec,
  type LocalServiceResult,
  type ProviderConnection,
  type ProviderFamilyId,
} from '@prompt-optimizer/core'
import ModelConnectionStatus from '../common/ModelConnectionStatus.vue'

const props = defineProps<{
  connections: ProviderConnection[]
  selectedId: string | null
  discoveredServices: LocalServiceResult[]
  isCompact: boolean
  isExtension: boolean
}>()

const emit = defineEmits<{
  (e: 'select', id: string): void
  (e: 'toggle', id: string, enabled: boolean): void
  (e: 'connectLocal', service: LocalServiceResult): void
}>()

const { t } = useI18n()
const searchQuery = ref('')
const statusFilter = ref<'all' | 'enabled' | 'disabled'>('all')

const filteredConnections = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return props.connections.filter((conn) => {
    if (statusFilter.value === 'enabled' && !conn.enabled) return false
    if (statusFilter.value === 'disabled' && conn.enabled) return false
    if (!q) return true
    if (conn.name.toLowerCase().includes(q) || conn.familyId.toLowerCase().includes(q)) return true
    for (const mod of ['text', 'image', 'video'] as const) {
      if (conn.capabilities[mod]?.models.some((m) => m.modelId.toLowerCase().includes(q))) {
        return true
      }
    }
    return false
  })
})

function getFamilyLabel(familyId: ProviderFamilyId): string {
  return getProviderFamilySpec(familyId).name
}

function isConnectionConfigured(conn: ProviderConnection): boolean {
  const spec = getProviderFamilySpec(conn.familyId)
  if (!spec.requiresApiKey) return true
  if (conn.auth.apiKey?.trim()) return true
  return (['text', 'image', 'video'] as const).some(
    (m) => Boolean(conn.capabilities[m]?.override?.apiKey?.trim()),
  )
}
</script>

<style scoped>
.provider-list {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  border-right: 1px solid var(--ui-border);
  background: var(--ui-surface);
}
.provider-list--compact {
  border-right: none;
}
.provider-list-toolbar {
  padding: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  border-bottom: 1px solid var(--ui-border);
}
.provider-filter-group {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
}
.provider-filter-group :deep(.n-radio-button) {
  text-align: center;
}
.provider-list-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px;
}
.provider-section-label {
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--ui-text-muted);
  padding: 4px 6px 6px;
}
.provider-section-label--spaced {
  margin-top: 14px;
}
.provider-empty-hint {
  font-size: 12px;
  color: var(--ui-text-muted);
  padding: 16px 8px;
  text-align: center;
}
.provider-cards {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.provider-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px;
  border-radius: var(--ui-radius-md);
  border: 1px solid transparent;
  cursor: pointer;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.provider-row:hover {
  background: var(--ui-surface-hover, rgba(128, 128, 128, 0.06));
}
.provider-row--selected {
  background: var(--ui-surface-active, rgba(24, 160, 88, 0.08));
  border-color: var(--ui-accent, #18a058);
}
.provider-row-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.provider-row-title-line {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}
.provider-row-name {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.provider-row-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.provider-family-text {
  font-size: 11px;
  color: var(--ui-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.provider-modality-badges {
  display: flex;
  gap: 3px;
  flex-shrink: 0;
}
.provider-row-actions {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.provider-row-chevron {
  color: var(--ui-text-muted);
}
.provider-local-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.provider-local-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  border-radius: var(--ui-radius-md);
  border: 1px dashed var(--ui-border);
  cursor: pointer;
}
.provider-local-chip:hover {
  border-color: var(--ui-accent, #18a058);
}
.provider-local-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.provider-local-name {
  font-size: 12px;
  font-weight: 600;
  color: var(--ui-text);
}
.provider-local-url {
  font-size: 11px;
  color: var(--ui-text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
