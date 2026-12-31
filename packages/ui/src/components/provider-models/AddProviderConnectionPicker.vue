<template>
  <AdaptiveModal
    :show="show"
    :title="t('modelManager.providerModels.pickerTitle')"
    presentation="dialog"
    :style="{ width: '680px', maxWidth: '94vw' }"
    @update:show="(val) => emit('update:show', val)"
  >
    <div class="picker-groups" data-testid="add-provider-picker">
      <div v-for="group in providerGroups" :key="group.titleKey" class="picker-group">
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
            <span class="picker-card-name">{{ getSpec(familyId).name }}</span>
            <span class="picker-card-badges">
              <NTag v-if="hasModality(familyId, 'text')" size="tiny" type="info" :bordered="false">
                {{ t('modelManager.providerModels.modalityBadgeText') }}
              </NTag>
              <NTag v-if="hasModality(familyId, 'image')" size="tiny" type="success" :bordered="false">
                {{ t('modelManager.providerModels.modalityBadgeImage') }}
              </NTag>
              <NTag v-if="!isExtension && hasModality(familyId, 'video')" size="tiny" type="warning" :bordered="false">
                {{ t('modelManager.providerModels.modalityBadgeVideo') }}
              </NTag>
            </span>
          </button>
        </div>
      </div>
    </div>
  </AdaptiveModal>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NTag } from 'naive-ui'
import { getProviderFamilySpec, type ModelModality, type ProviderFamilyId } from '@prompt-optimizer/core'
import AdaptiveModal from '../common/AdaptiveModal.vue'

const props = defineProps<{
  show: boolean
  isExtension: boolean
}>()

const emit = defineEmits<{
  (e: 'update:show', value: boolean): void
  (e: 'pick', familyId: ProviderFamilyId): void
}>()

const { t } = useI18n()

const providerGroups = computed<Array<{ titleKey: string; families: ProviderFamilyId[] }>>(() => {
  const multiModal: ProviderFamilyId[] = [
    'openai',
    'gemini',
    'grok',
    'dashscope',
    'volcengine-ark',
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
    ...(props.isExtension ? [] : ['byteplus' as ProviderFamilyId]),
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
</script>

<style scoped>
.picker-groups {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.picker-group-title {
  font-size: 12px;
  font-weight: 600;
  color: var(--ui-text-muted);
  margin-bottom: 8px;
}
.picker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(175px, 1fr));
  gap: 8px;
}
.picker-card {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 10px 12px;
  border-radius: var(--ui-radius-md);
  border: 1px solid var(--ui-border);
  background: var(--ui-surface);
  color: var(--ui-text);
  cursor: pointer;
  text-align: left;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}
.picker-card:hover {
  border-color: var(--ui-accent, #18a058);
  background: var(--ui-surface-subtle);
}
.picker-card-name {
  font-size: 13px;
  font-weight: 500;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.picker-card-badges {
  display: flex;
  gap: 3px;
  flex-shrink: 0;
}
</style>
