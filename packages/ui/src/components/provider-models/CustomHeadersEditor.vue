<template>
  <div class="custom-headers-panel" data-testid="custom-headers-editor">
    <div v-for="(row, index) in rows" :key="index" class="custom-header-row">
      <NInput
        :value="row.key"
        size="small"
        class="custom-header-key"
        :placeholder="t('modelManager.customHeaders.namePlaceholder')"
        @update:value="(val) => updateRow(index, { key: val })"
      />
      <NInput
        :value="row.value"
        size="small"
        type="password"
        show-password-on="click"
        class="custom-header-value"
        :placeholder="t('modelManager.customHeaders.valuePlaceholder')"
        @update:value="(val) => updateRow(index, { value: val })"
      />
      <NButton size="small" quaternary type="error" @click="removeRow(index)">
        <template #icon><Trash2 :size="13" /></template>
      </NButton>
    </div>

    <div v-if="validationError" class="custom-headers-error" role="alert">
      {{ validationError }}
    </div>

    <NButton size="tiny" secondary @click="addRow">
      <template #icon><Plus :size="12" /></template>
      {{ t('modelManager.customHeaders.add') }}
    </NButton>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Plus, Trash2 } from '@lucide/vue'
import { NButton, NInput } from 'naive-ui'
import { validateCustomRequestHeaders } from '@prompt-optimizer/core'

const props = defineProps<{
  modelValue?: Record<string, string>
}>()

const emit = defineEmits<{
  (e: 'update:modelValue', value: Record<string, string> | undefined): void
  (e: 'validChange', valid: boolean): void
}>()

const { t } = useI18n()
const rows = ref<Array<{ key: string; value: string }>>([])
const validationError = ref('')

function syncFromProp(headers?: Record<string, string>) {
  const entries = Object.entries(headers ?? {})
  const currentMap: Record<string, string> = {}
  for (const r of rows.value) {
    if (r.key.trim()) currentMap[r.key.trim()] = r.value
  }
  if (JSON.stringify(currentMap) === JSON.stringify(headers ?? {})) return
  rows.value = entries.map(([key, value]) => ({ key, value }))
}

watch(() => props.modelValue, syncFromProp, { immediate: true, deep: true })

function commitRows() {
  const nonEmpty = rows.value.filter((r) => r.key.trim() !== '' || r.value !== '')
  if (nonEmpty.length === 0) {
    validationError.value = ''
    emit('validChange', true)
    emit('update:modelValue', undefined)
    return
  }
  const candidate: Record<string, string> = {}
  for (const r of nonEmpty) {
    candidate[r.key] = r.value
  }
  const result = validateCustomRequestHeaders(candidate)
  if (!result.valid) {
    const firstErr = result.errors[0]
    const reasonKey = firstErr?.reason ? `modelManager.customHeaders.validation.${firstErr.reason}` : ''
    validationError.value = reasonKey
      ? `${firstErr.key}: ${t(reasonKey)}`
      : t('modelManager.customHeaders.validation.invalid-value')
    emit('validChange', false)
    return
  }
  validationError.value = ''
  emit('validChange', true)
  const clean: Record<string, string> = {}
  for (const r of nonEmpty) {
    const trimmedKey = r.key.trim()
    if (trimmedKey) clean[trimmedKey] = r.value.trim()
  }
  emit('update:modelValue', Object.keys(clean).length > 0 ? clean : undefined)
}

function addRow() {
  rows.value.push({ key: '', value: '' })
}

function removeRow(index: number) {
  rows.value.splice(index, 1)
  commitRows()
}

function updateRow(index: number, patch: Partial<{ key: string; value: string }>) {
  rows.value[index] = { ...rows.value[index], ...patch }
  commitRows()
}
</script>

<style scoped>
.custom-headers-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.custom-header-row {
  display: grid;
  grid-template-columns: minmax(110px, 1fr) minmax(130px, 1.3fr) auto;
  gap: 6px;
  align-items: center;
}
.custom-headers-error {
  font-size: 12px;
  color: var(--n-error-color, #d03050);
}
</style>
