<template>
  <NEmpty v-if="!models.length" :description="t('modelManager.noConnections')" />
  <div v-else-if="isCompact" class="mobile-text-model-list" :data-testid="`mobile-${kind}-model-list`">
    <NInput
      v-model:value="search"
      :placeholder="t('common.search')"
      :aria-label="t('common.search')"
      clearable
      :data-testid="`${kind}-model-search`"
    />
    <MobileModelRow
      v-for="model in filteredModels"
      :key="model.id"
      :data-testid="`${kind}-model-row-${model.id}`"
      :title="model.name"
      :subtitle="[model.provider !== model.name ? model.provider : '', t('modelManager.defaultModelValue', { model: model.model })].filter(Boolean).join(' · ')"
      :enabled="model.enabled"
      :testing="isTestingConnectionFor(model.id)"
      :test-label="t('common.test')" :test-hint="testHint"
      :menu-options="mobileActions(model)"
      @edit="emit('edit', model.id)"
      @test="emit('test', model.id)"
      @action="handleMobileAction($event, model)"
    >
      <div v-if="model.tags.length" class="mobile-text-model-capabilities">
        <span v-for="tag in model.tags" :key="tag.label" :class="{ 'mobile-text-model-restriction': tag.type === 'error' }">{{ tag.label }}</span>
      </div>
    </MobileModelRow>
    <NEmpty v-if="!filteredModels.length" :description="t('common.noContent')" size="small" />
  </div>
  <div v-else class="model-list-desktop">
    <div class="model-list-toolbar">
      <NInput
        v-model:value="search"
        size="small"
        clearable
        class="model-list-search"
        :placeholder="t('common.search')"
        :aria-label="t('common.search')"
        :data-testid="`${kind}-model-search`"
      >
        <template #prefix><UiSearch :size="14" aria-hidden="true" /></template>
      </NInput>
      <NRadioGroup v-model:value="statusFilter" size="small" class="model-list-filter">
        <NRadioButton value="all">{{ t('common.all') }}</NRadioButton>
        <NRadioButton value="enabled">{{ t('common.enabled') }}</NRadioButton>
        <NRadioButton value="disabled">{{ t('common.disabled') }}</NRadioButton>
      </NRadioGroup>
    </div>

    <NEmpty v-if="!filteredModels.length" :description="t('common.noContent')" size="small" class="model-list-empty" />
    <NSpace v-else vertical :size="10" class="model-list-stack">
      <NCard
        v-for="model in filteredModels"
        :key="model.id"
        :data-testid="`${kind}-model-row-${model.id}`"
        size="small"
        hoverable
        class="model-config-card"
        :class="{ 'model-config-card--disabled': !model.enabled }"
      >
        <template #header>
          <div class="model-card-heading">
            <div class="model-card-title-row">
              <NText strong class="model-card-title"><ModelConnectionStatus :enabled="model.enabled" :configured="model.configured" />{{ model.name }}</NText>
              <NTag v-if="!model.enabled" type="warning" size="small" round :bordered="false">
                {{ t('modelManager.disabled') }}
              </NTag>
            </div>

            <div class="model-card-meta-row">
              <span class="model-card-subtitle">
                {{ [model.provider !== model.name ? model.provider : '', t('modelManager.defaultModelValue', { model: model.model })].filter(Boolean).join(' · ') }}
              </span>
              <span v-if="model.tags.length" class="model-card-tags">
                <NTag
                  v-for="tag in model.tags"
                  :key="tag.label"
                  :type="tag.type === 'error' || tag.type === 'warning' ? tag.type : 'default'"
                  size="small"
                  round
                  :bordered="false"
                  class="model-card-tag"
                >
                  {{ tag.label }}
                </NTag>
              </span>
            </div>
          </div>
        </template>

        <template #header-extra>
          <div @click.stop class="model-card-actions">
            <NSwitch
              size="small"
              :value="model.enabled"
              :aria-label="t(model.enabled ? 'common.disable' : 'common.enable')"
              :title="t(model.enabled ? 'common.disable' : 'common.enable')"
              :data-testid="`${kind}-model-toggle-${model.id}`"
              @update:value="(enabled: boolean) => emit(enabled ? 'enable' : 'disable', model.id)"
            />

            <NButton
              @click="emit('test', model.id)"
              :aria-label="t('modelManager.testConnection')" :title="testHint"
              size="small"
              secondary
              :disabled="isTestingConnectionFor(model.id)"
              :loading="isTestingConnectionFor(model.id)"
            >
              <template #icon>
                <UiLink />
              </template>
              <span class="hidden md:inline">{{ t('modelManager.testConnection') }}</span>
            </NButton>

            <NButton
              @click="emit('edit', model.id)"
              :aria-label="t('common.edit')"
              size="small"
              secondary
            >
              <template #icon>
                <UiSquarePen />
              </template>
              <span class="hidden md:inline">{{ t('common.edit') }}</span>
            </NButton>

            <NDropdown
              v-if="desktopOverflowActions(model).length"
              trigger="click"
              placement="bottom-end"
              :options="desktopOverflowActions(model)"
              @select="(key: string | number) => handleOverflowAction(String(key), model)"
            >
              <NButton
                size="small"
                quaternary
                class="model-card-more-button"
                :aria-label="t('workspace.moreOptions')"
                :title="t('workspace.moreOptions')"
                :data-testid="`${kind}-model-more-${model.id}`"
              >
                <template #icon>
                  <UiEllipsisVertical :size="15" aria-hidden="true" />
                </template>
              </NButton>
            </NDropdown>
          </div>
        </template>
      </NCard>
    </NSpace>
  </div>
</template>

<script lang="ts">
export interface ModelConfigListItem {
  id: string
  name: string
  provider: string
  model: string
  modelId?: string
  enabled: boolean
  configured: boolean
  deletable: boolean
  clonable?: boolean
  tags: { label: string; type: 'default' | 'success' | 'info' | 'warning' | 'error' }[]
}
</script>

<script setup lang="ts">
import { Link as UiLink, SquarePen as UiSquarePen, Search as UiSearch, EllipsisVertical as UiEllipsisVertical } from '@lucide/vue'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NCard, NDropdown, NTag, NText, NSpace, NInput, NEmpty, NRadioGroup, NRadioButton, NSwitch, type DropdownOption } from 'naive-ui'
import ModelConnectionStatus from './ModelConnectionStatus.vue'
import MobileModelRow from './MobileModelRow.vue'
import { useWorkspaceLayout } from '../../composables/ui/useWorkspaceLayout'

const props = defineProps<{ kind: string; models: ModelConfigListItem[]; testHint?: string; isTestingConnectionFor: (id: string) => boolean }>()
const emit = defineEmits(['test', 'edit', 'clone', 'enable', 'disable', 'delete'])
const { t } = useI18n()
const { isCompact } = useWorkspaceLayout()
const search = ref('')
const statusFilter = ref<'all' | 'enabled' | 'disabled'>('all')
const filteredModels = computed(() => {
  const query = search.value.trim().toLocaleLowerCase()
  return props.models.filter(model => {
    if (!isCompact.value) {
      if (statusFilter.value === 'enabled' && !model.enabled) return false
      if (statusFilter.value === 'disabled' && model.enabled) return false
    }
    if (!query) return true
    return [model.name, model.provider, model.model, model.modelId]
      .some(value => value?.toLocaleLowerCase().includes(query))
  })
})
const mobileActions = (model: ModelConfigListItem): DropdownOption[] => [
  ...(model.clonable !== false ? [{ label: t('modelManager.cloneModel'), key: 'clone' }] : []),
  { label: t(model.enabled ? 'common.disable' : 'common.enable'), key: model.enabled ? 'disable' : 'enable' },
  ...(model.deletable ? [{ label: t('common.delete'), key: 'delete' }] : []),
]
const desktopOverflowActions = (model: ModelConfigListItem): DropdownOption[] => {
  const items: DropdownOption[] = []
  if (model.clonable !== false) {
    items.push({ label: t('modelManager.cloneModel'), key: 'clone' })
  }
  if (model.clonable !== false && model.deletable) {
    items.push({ type: 'divider', key: 'divider' })
  }
  if (model.deletable) {
    items.push({ label: t('common.delete'), key: 'delete', props: { style: 'color: var(--ui-error);' } })
  }
  return items
}
const handleMobileAction = (action: string, model: ModelConfigListItem) => {
  if ((action === 'clone' && model.clonable !== false) || action === 'enable' || action === 'disable' || (action === 'delete' && model.deletable)) {
    emit(action, model.id)
  }
}
const handleOverflowAction = (action: string, model: ModelConfigListItem) => {
  if ((action === 'clone' && model.clonable !== false) || (action === 'delete' && model.deletable)) {
    emit(action, model.id)
  }
}
</script>

<style scoped>
.mobile-text-model-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.mobile-text-model-capabilities {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  color: var(--compact-muted);
  font-size: 12px;
  line-height: 1.4;
}

.mobile-text-model-restriction {
  color: var(--n-error-color);
}

.model-list-desktop {
  display: flex;
  flex-direction: column;
  gap: var(--ui-space-3);
  width: 100%;
}

.model-list-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ui-space-2);
  flex-wrap: wrap;
}

.model-list-search {
  flex: 1 1 200px;
  max-width: 280px;
}

.model-list-filter {
  flex-shrink: 0;
}

.model-list-empty {
  padding: var(--ui-space-6) 0;
}

.model-list-stack {
  width: 100%;
}

.model-config-card {
  border-radius: var(--ui-radius-lg);
}

.model-config-card--disabled {
  opacity: 0.78;
}

.model-config-card :deep(.n-card-header) {
  padding: var(--ui-space-3) var(--ui-space-4);
}

.model-config-card :deep(.n-card__content) {
  display: none;
}

.model-card-heading {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
  max-width: 100%;
}

.model-card-title-row {
  display: flex;
  align-items: center;
  gap: var(--ui-space-2);
  flex-wrap: wrap;
}

.model-card-title {
  color: var(--ui-text-1);
  font-size: var(--ui-text-base);
}

.model-card-meta-row {
  display: flex;
  align-items: center;
  gap: var(--ui-space-2);
  flex-wrap: wrap;
}

.model-card-subtitle {
  color: var(--ui-text-2);
  font-size: var(--ui-text-xs);
  font-weight: 400;
  line-height: 1.4;
}

.model-card-tags {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

.model-card-tag {
  font-weight: 400;
}

.model-card-actions {
  display: inline-flex;
  align-items: center;
  gap: var(--ui-space-2);
  flex-wrap: nowrap;
}

.model-card-more-button {
  width: 28px;
  height: 28px;
  padding: 0;
}
</style>
