<template>
  <AdaptiveModal
    :show="show"
    :title="t('modelManager.providerModels.pickerTitle')"
    presentation="dialog"
    :style="{ width: '700px', maxWidth: '94vw' }"
    @update:show="(val) => emit('update:show', val)"
  >
    <div class="picker-shell" data-testid="add-provider-picker">
      <div class="picker-toolbar">
        <NInput
          v-model:value="query"
          size="small"
          clearable
          :placeholder="t('modelManager.providerModels.pickerSearchPlaceholder')"
          data-testid="picker-search-input"
        >
          <template #prefix>
            <Search :size="14" />
          </template>
        </NInput>

        <div class="picker-filters" role="tablist">
          <button
            v-for="filter in filterItems"
            :key="filter.value"
            type="button"
            role="tab"
            :aria-selected="activeFilter === filter.value"
            class="picker-filter-pill"
            :class="{ 'picker-filter-pill--active': activeFilter === filter.value }"
            @click="activeFilter = filter.value"
          >
            {{ filter.label }}
          </button>
        </div>
      </div>

      <button
        v-if="hasDesktopSubscription && !query.trim() && (activeFilter === 'all' || activeFilter === 'text')"
        type="button"
        class="picker-oauth-card"
        data-testid="pick-chatgpt-subscription"
        @click="selectChatGPTSubscription"
      >
        <ProviderBrandIcon family-id="chatgpt-subscription" size="md" />
        <div class="picker-oauth-text">
          <span class="picker-oauth-title">{{ t('chatgptSubscription.connect') }}</span>
          <span class="picker-oauth-desc">{{ t('chatgptSubscription.description') }}</span>
        </div>
        <span class="picker-oauth-tag">OAuth</span>
      </button>

      <div class="picker-groups">
        <div v-for="group in filteredGroups" :key="group.titleKey" class="picker-group">
          <div class="picker-group-title">{{ t(group.titleKey) }}</div>
          <div class="picker-grid">
            <button
              v-for="familyId in group.families"
              :key="familyId"
              type="button"
              class="picker-card"
              :data-testid="`pick-family-${familyId}`"
              @click="selectFamily(familyId)"
            >
              <ProviderBrandIcon :family-id="familyId" size="md" />
              <div class="picker-card-body">
                <span class="picker-card-name">{{ getSpec(familyId).name }}</span>
                <span class="picker-card-badges">
                  <span v-if="hasModality(familyId, 'text')" class="picker-badge">
                    {{ t('modelManager.providerModels.modalityBadgeText') }}
                  </span>
                  <span v-if="hasModality(familyId, 'image')" class="picker-badge">
                    {{ t('modelManager.providerModels.modalityBadgeImage') }}
                  </span>
                  <span v-if="!isExtension && hasModality(familyId, 'video')" class="picker-badge">
                    {{ t('modelManager.providerModels.modalityBadgeVideo') }}
                  </span>
                </span>
              </div>
            </button>
          </div>
        </div>

        <div v-if="filteredGroups.length === 0" class="picker-empty">
          {{ t('model.selector.empty') }}
        </div>
      </div>
    </div>
  </AdaptiveModal>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Search } from '@lucide/vue'
import { NInput } from 'naive-ui'
import { getProviderFamilySpec, type ModelModality, type ProviderFamilyId } from '@prompt-optimizer/core'
import AdaptiveModal from '../common/AdaptiveModal.vue'
import ProviderBrandIcon from './ProviderBrandIcon.vue'

type PickerFilter = 'all' | 'text' | 'image' | 'video' | 'local'

const props = defineProps<{
  show: boolean
  isExtension: boolean
  hasDesktopSubscription?: boolean
}>()

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void
  (e: 'pick', familyId: ProviderFamilyId): void
  (e: 'pickSubscription'): void
}>()

const { t } = useI18n()
const query = ref('')
const activeFilter = ref<PickerFilter>('all')

watch(
  () => props.show,
  (visible) => {
    if (visible) {
      query.value = ''
      activeFilter.value = 'all'
    }
  },
)

const filterItems = computed(() => {
  const items: Array<{ value: PickerFilter; label: string }> = [
    { value: 'all', label: t('modelManager.providerModels.filterAll') },
    { value: 'text', label: t('modelManager.providerModels.modalityText') },
    { value: 'image', label: t('modelManager.providerModels.modalityImage') },
  ]
  if (!props.isExtension) {
    items.push({ value: 'video', label: t('modelManager.providerModels.modalityVideo') })
  }
  items.push({ value: 'local', label: t('modelManager.providerModels.pickerFilterLocal') })
  return items
})

const LOCAL_FAMILIES = new Set<ProviderFamilyId>([
  'ollama',
  'magpie',
  'local-gateway',
  'openai-compatible',
  'chrome-built-in',
])

const baseGroups = computed<Array<{ titleKey: string; families: ProviderFamilyId[] }>>(() => {
  const multiModal: ProviderFamilyId[] = [
    'openai',
    'gemini',
    'grok',
    'dashscope',
    'volcengine-ark',
    ...(props.isExtension ? [] : ['byteplus' as ProviderFamilyId]),
    'minimax',
    'openrouter',
    'siliconflow',
    'cloudflare',
    'modelscope',
  ]
  const textCloud: ProviderFamilyId[] = [
    'deepseek',
    'anthropic',
    'zhipu',
    'xiaomi-mimo-token-plan',
  ]
  const localCustom: ProviderFamilyId[] = [
    'ollama',
    'magpie',
    'local-gateway',
    'openai-compatible',
    'chrome-built-in',
  ]
  return [
    { titleKey: 'modelManager.providerModels.pickerMultiModal', families: multiModal },
    { titleKey: 'modelManager.providerModels.pickerTextCloud', families: textCloud },
    { titleKey: 'modelManager.providerModels.pickerLocalCustom', families: localCustom },
  ]
})

function matchesFilter(familyId: ProviderFamilyId): boolean {
  const q = query.value.trim().toLowerCase()
  const spec = getProviderFamilySpec(familyId)
  if (q && !spec.name.toLowerCase().includes(q) && !familyId.toLowerCase().includes(q)) {
    return false
  }
  if (activeFilter.value === 'all') return true
  if (activeFilter.value === 'local') return LOCAL_FAMILIES.has(familyId)
  return spec.supportedModalities.includes(activeFilter.value)
}

const filteredGroups = computed(() =>
  baseGroups.value
    .map((group) => ({ ...group, families: group.families.filter(matchesFilter) }))
    .filter((group) => group.families.length > 0),
)

function getSpec(familyId: ProviderFamilyId) {
  return getProviderFamilySpec(familyId)
}

function hasModality(familyId: ProviderFamilyId, modality: ModelModality): boolean {
  return getProviderFamilySpec(familyId).supportedModalities.includes(modality)
}

function selectFamily(familyId: ProviderFamilyId) {
  emit('pick', familyId)
  emit('update:show', false)
}

function selectChatGPTSubscription() {
  emit('pickSubscription')
  emit('update:show', false)
}
</script>

<style scoped>
.picker-shell {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.picker-toolbar {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.picker-filters {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}
.picker-filter-pill {
  border: 1px solid var(--ui-border);
  background: var(--ui-surface);
  color: var(--ui-text-2);
  font-size: 12px;
  padding: 3px 10px;
  border-radius: var(--ui-radius-pill);
  cursor: pointer;
  transition: background-color 140ms var(--ui-ease), color 140ms var(--ui-ease), border-color 140ms var(--ui-ease);
}
.picker-filter-pill:hover {
  color: var(--ui-text-1);
  border-color: var(--ui-border-strong);
}
.picker-filter-pill--active {
  background: var(--ui-primary);
  color: var(--ui-primary-fg);
  border-color: var(--ui-primary);
}
.picker-oauth-card {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px 12px;
  border-radius: var(--ui-radius-md);
  border: 1px solid var(--ui-border);
  background: var(--ui-surface-subtle);
  color: var(--ui-text-1);
  text-align: left;
  cursor: pointer;
  transition: border-color 140ms var(--ui-ease), background-color 140ms var(--ui-ease);
}
.picker-oauth-card:hover {
  border-color: var(--ui-primary-border);
  background: var(--ui-surface-hover);
}
.picker-oauth-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.picker-oauth-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-text-1);
}
.picker-oauth-desc {
  font-size: 11px;
  color: var(--ui-text-2);
}
.picker-oauth-tag {
  font-size: 11px;
  font-weight: 500;
  padding: 2px 7px;
  border-radius: var(--ui-radius-pill);
  background: var(--ui-surface-well);
  color: var(--ui-text-2);
}
.picker-groups {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-height: min(56vh, 460px);
  overflow-y: auto;
  padding-right: 2px;
}
.picker-group-title {
  font-size: 11px;
  font-weight: 600;
  color: var(--ui-text-3);
  margin-bottom: 8px;
  letter-spacing: 0.03em;
}
.picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(195px, 1fr));
  gap: 8px;
}
.picker-card {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: var(--ui-radius-md);
  border: 1px solid var(--ui-border);
  background: var(--ui-surface);
  color: var(--ui-text-1);
  cursor: pointer;
  text-align: left;
  transition: border-color 140ms var(--ui-ease), background-color 140ms var(--ui-ease);
}
.picker-card:hover {
  border-color: var(--ui-primary-border);
  background: var(--ui-surface-hover);
}
.picker-card-body {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.picker-card-name {
  font-size: 13px;
  font-weight: 500;
  color: var(--ui-text-1);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.picker-card-badges {
  display: flex;
  gap: 4px;
}
.picker-badge {
  font-size: 10px;
  line-height: 15px;
  padding: 0 5px;
  border-radius: var(--ui-radius-xs);
  background: var(--ui-surface-well);
  color: var(--ui-text-2);
  font-weight: 500;
}
.picker-empty {
  padding: 28px 12px;
  text-align: center;
  font-size: 13px;
  color: var(--ui-text-3);
}
</style>
