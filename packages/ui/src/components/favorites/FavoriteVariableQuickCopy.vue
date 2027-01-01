<template>
  <FavoriteSurfaceSection
    v-if="variables.length > 0"
    :title="t('favorites.manager.preview.variableFill.title')"
    variant="content"
    class="favorite-variable-quick-copy"
    data-testid="favorite-variable-quick-copy"
  >
    <template #headerExtra>
      <NTag size="small" :bordered="false" :type="remainingCount === 0 ? 'success' : 'info'">
        {{
          remainingCount === 0
            ? t('favorites.manager.preview.variableFill.allFilled')
            : t('favorites.manager.preview.variableFill.remainingCount', { count: remainingCount })
        }}
      </NTag>
    </template>

    <div class="favorite-variable-quick-copy__fields">
      <div
        v-for="variable in variables"
        :key="variable.name"
        class="favorite-variable-quick-copy__field"
      >
        <label class="favorite-variable-quick-copy__label" :for="`fav-var-${variable.name}`">
          <span>{{ variable.name }}</span>
          <span v-if="variable.required" class="favorite-variable-quick-copy__required" aria-hidden="true">*</span>
        </label>
        <NSelect
          v-if="variable.options.length > 0"
          :id="`fav-var-${variable.name}`"
          :value="values[variable.name] || null"
          :options="variable.options.map((opt) => ({ label: opt, value: opt }))"
          :placeholder="variable.description || t('favorites.manager.preview.variableFill.placeholder', { name: variable.name })"
          size="small"
          clearable
          filterable
          tag
          :data-testid="`favorite-variable-input-${variable.name}`"
          @update:value="(val: string | null) => { values[variable.name] = val ?? '' }"
        />
        <NInput
          v-else
          :id="`fav-var-${variable.name}`"
          v-model:value="values[variable.name]"
          :placeholder="variable.description || t('favorites.manager.preview.variableFill.placeholder', { name: variable.name })"
          size="small"
          clearable
          :data-testid="`favorite-variable-input-${variable.name}`"
        />
      </div>
    </div>

    <div class="favorite-variable-quick-copy__actions">
      <NButton
        size="small"
        quaternary
        data-testid="favorite-variable-reset"
        @click="resetValues"
      >
        {{ t('favorites.manager.preview.variableFill.reset') }}
      </NButton>
      <NButton
        size="small"
        type="primary"
        data-testid="favorite-variable-copy-filled"
        @click="copyFilledContent"
      >
        <template #icon>
          <NIcon :size="15"><Copy /></NIcon>
        </template>
        {{ t('favorites.manager.preview.variableFill.copyFilled') }}
      </NButton>
    </div>
  </FavoriteSurfaceSection>
</template>

<script setup lang="ts">
import { computed, inject, reactive, watch, type Ref } from 'vue'
import { NButton, NIcon, NInput, NSelect, NTag } from 'naive-ui'
import { Copy } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import type { AppServices } from '../../types/services'
import type { FavoriteReproducibility } from '../../utils/favorite-reproducibility'
import {
  createInitialVariableFillValues,
  extractFavoriteFillVariables,
  renderFavoriteWithVariables,
} from '../../utils/favorite-variable-fill'
import { useToast } from '../../composables/ui/useToast'
import FavoriteSurfaceSection from './FavoriteSurfaceSection.vue'

const props = defineProps<{
  content: string
  reproducibility?: FavoriteReproducibility
  favoriteId?: string
}>()

const { t } = useI18n()
const toast = useToast()
const services = inject<Ref<AppServices | null> | null>('services', null)

const variables = computed(() => extractFavoriteFillVariables(props.content, props.reproducibility))
const values = reactive<Record<string, string>>({})

const syncValues = (resetAll = false) => {
  const defaults = createInitialVariableFillValues(variables.value)
  const validKeys = new Set(Object.keys(defaults))
  for (const existingKey of Object.keys(values)) {
    if (resetAll || !validKeys.has(existingKey)) {
      delete values[existingKey]
    }
  }
  for (const [key, defaultValue] of Object.entries(defaults)) {
    if (resetAll || !(key in values)) {
      values[key] = defaultValue
    }
  }
}

watch(
  () => [props.favoriteId, props.content, props.reproducibility] as const,
  ([nextId], prev) => {
    syncValues(prev ? nextId !== prev[0] : true)
  },
  { immediate: true },
)

const remainingCount = computed(() =>
  variables.value.filter((variable) => !(values[variable.name] || '').trim()).length,
)

const resetValues = () => {
  syncValues(true)
}

const copyFilledContent = async () => {
  const rendered = renderFavoriteWithVariables(props.content, values)
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(rendered)
      toast.success(t('favorites.manager.preview.variableFill.copiedSuccess'))
      if (props.favoriteId && services?.value?.favoriteManager) {
        void services.value.favoriteManager.incrementUseCount(props.favoriteId).catch(() => {})
      }
      return
    }
    toast.error(t('favorites.manager.actions.copyFailed'))
  } catch {
    toast.error(t('favorites.manager.actions.copyFailed'))
  }
}
</script>

<style scoped>
.favorite-variable-quick-copy__fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 8px 10px;
}

.favorite-variable-quick-copy__field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.favorite-variable-quick-copy__label {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: var(--ui-text-xs);
  font-weight: 600;
  color: var(--ui-text-2);
}

.favorite-variable-quick-copy__required {
  color: var(--ui-error);
}

.favorite-variable-quick-copy__actions {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 10px;
}
</style>
