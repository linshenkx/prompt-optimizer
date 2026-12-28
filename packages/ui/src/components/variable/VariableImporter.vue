<template>
  <NModal 
    v-model:show="localVisible"
    preset="card" 
    :title="t('variables.importer.title')"
    size="large"
    :segmented="{ content: true }"
    class="variable-importer-modal"
    @after-leave="onAfterLeave"
    @close="cancel"
    :mask-closable="!isCompact || !isBusy"
    compact-class="mobile-variable-importer"
    @mask-click="cancel"
    @esc="cancel"
  >

    <!-- 导入方式选择 -->
    <NTabs v-model:value="activeMethod" type="segment">
      <NTabPane name="file" :tab="t('variables.importer.fromFile')">
        <NSpace vertical>
          <NUpload
            :file-list="[]"
            :max="1"
            accept=".csv,.txt"
            :show-file-list="true"
            :on-before-upload="handleBeforeUpload"
            drag
          >
            <NUploadDragger>
              <div class="import-drop-area" :class="{ 'import-drop-area--compact': isCompact }">
                <NIcon :size="isCompact ? 32 : 48" class="import-drop-icon">
                  <UiUpload />
                </NIcon>
                <NText>
                  {{ t('variables.importer.dropFile') }}
                </NText>
                <div>
                  <NText depth="3" class="import-help">
                    {{ t('variables.importer.orClickToSelect') }}
                  </NText>
                </div>
              </div>
            </NUploadDragger>
          </NUpload>

          <NAlert type="info">
            <template #icon>
              <NIcon :size="16">
                <UiInfo />
              </NIcon>
            </template>
            <template #header>
              {{ t('variables.importer.fileRequirements') }}
            </template>
            <NUl>
              <NLi>{{ t('variables.importer.supportedFormats') }}: CSV, TXT</NLi>
              <NLi>{{ t('variables.importer.maxSize') }}: 10MB</NLi>
              <NLi>{{ t('variables.importer.structureExample') }}</NLi>
            </NUl>
          </NAlert>
        </NSpace>
      </NTabPane>
      <NTabPane name="text" :tab="t('variables.importer.fromText')">
        <NSpace vertical>
          <NFormItem :label="t('variables.importer.textFormat')" label-placement="top">
            <NRadioGroup v-model:value="textFormat">
              <NSpace>
                <NRadio value="csv">CSV</NRadio>
                <NRadio value="txt">{{ t('variables.importer.keyValuePairs') }}</NRadio>
              </NSpace>
            </NRadioGroup>
          </NFormItem>
          <NFormItem :label="getTextInputLabel()" label-placement="top">
            <NInput
              v-model:value="importText"
              type="textarea"
              :placeholder="getTextInputPlaceholder()"
              :autosize="isCompact ? { minRows: 5, maxRows: 10 } : { minRows: 10, maxRows: 15 }"
              class="import-text-input"
            />
            <template #feedback>
              <NText depth="3" class="import-help">
                {{ getTextInputHelp() }}
              </NText>
            </template>
          </NFormItem>
        </NSpace>
      </NTabPane>
    </NTabs>

    <!-- 文件选择反馈 -->
    <NAlert v-if="selectedFile && activeMethod === 'file'" type="success" size="small">
        <template #icon>
          <NIcon :size="16">
            <UiCheck />
          </NIcon>
        </template>
        {{ t('variables.importer.selectedFile') }}: {{ selectedFile.name }} ({{ (selectedFile.size / 1024).toFixed(1) }} KB)
    </NAlert>

    <!-- 预览区域 -->
    <div v-if="hasPreviewData" class="import-preview-section">
      <NCard size="small" class="ui-subtle-surface">
        <template #header>
          <NText strong class="ui-panel-title">
            {{ t('variables.importer.previewTitle', { count: Object.keys(previewVariables).length }) }}
          </NText>
        </template>
        <NScrollbar class="import-preview-scroll">
          <NList hoverable :show-divider="false">
            <NListItem v-for="[name, value] in Object.entries(previewVariables)" :key="name" class="import-preview-row">
              <NSpace size="small">
                <NText code>{{ formatVariableName(name) }}</NText>
                <NText depth="2">{{ truncateValue(value) }}</NText>
              </NSpace>
            </NListItem>
          </NList>
        </NScrollbar>
      </NCard>
    </div>

    <NAlert v-if="saveError" type="error">{{ saveError }}</NAlert>

    <!-- 错误信息 -->
    <NAlert v-if="error" type="error" size="small">
        <template #icon>
          <NIcon :size="16">
            <UiCircleX />
          </NIcon>
        </template>
        {{ error }}
    </NAlert>

    <template #footer>
      <div class="import-actions">
        <NButton @click="cancel" :disabled="isBusy">
          {{ t('common.cancel') }}
        </NButton>
        <NButton 
          type="primary"
          @click="importVariables"
          :disabled="!canImport || isBusy"
          :loading="isBusy"
        >
          {{ t('variables.importer.import') }}
        </NButton>
      </div>
    </template>
  </NModal>
</template>

<script setup lang="ts">
import { Upload as UiUpload, Info as UiInfo, Check as UiCheck, CircleX as UiCircleX } from '@lucide/vue'
import NModal from '../common/AdaptiveModal.vue'
import { ref, computed, watch } from 'vue'

import { useI18n } from 'vue-i18n'
import { 
  NButton, NTabs, NTabPane, NUpload, NUploadDragger, NText,
  NAlert, NUl, NLi, NFormItem, NInput, NSpace,
  NRadioGroup, NRadio, NCard, NList, NListItem, NScrollbar, NIcon,
  type UploadFileInfo 
} from 'naive-ui'

import { useWorkspaceLayout } from '../../composables/ui/useWorkspaceLayout'
import { useConfirmDialog } from '../../composables/ui/useConfirmDialog'
import { isValidVariableName, PREDEFINED_VARIABLES } from '../../types/variable'

const { t } = useI18n()
const { isCompact } = useWorkspaceLayout()
const confirmDialog = useConfirmDialog()

interface Emits {
  (e: 'import', variables: Record<string, string>): void
  (e: 'cancel'): void
  (e: 'update:show', value: boolean): void
}
const emit = defineEmits<Emits>()

// 可见性（与父组件同步，用于一致的过渡动画）
const props = defineProps<{ show?: boolean; saving?: boolean; saveError?: string }>()
const localVisible = computed({
  get: () => props.show ?? true,
  set: (val: boolean) => {
    if (!val && isCompact.value) void requestClose()
    else emit('update:show', val)
  }
})


// 状态管理
const loading = ref(false)
const isBusy = computed(() => loading.value || props.saving)
const confirmingClose = ref(false)
const activeMethod = ref<'file' | 'text'>('file')
const importText = ref('')
const error = ref('')
const textFormat = ref<'csv' | 'txt'>('csv')
const selectedFile = ref<File | null>(null)
const previewVariables = ref<Record<string, string>>({})

// 计算属性
const canImport = computed(() => {
  if (activeMethod.value === 'file') {
    return selectedFile.value !== null && Object.keys(previewVariables.value).length > 0 && !error.value
  }
  return importText.value.trim() !== '' && !error.value
})

const hasPreviewData = computed(() => {
  return Object.keys(previewVariables.value).length > 0
})

const formatVariableName = (name: string) => `{{${name}}}`

// 工具函数
const truncateValue = (value: string, maxLength: number = 60): string => {
  if (value.length <= maxLength) return value
  return value.substring(0, maxLength) + '...'
}

// 文本输入相关的计算方法
const getTextInputLabel = (): string => {
  const labels = {
    csv: t('variables.importer.csvText'),
    txt: t('variables.importer.txtText')
  }
  return labels[textFormat.value] || labels.csv
}

const getTextInputPlaceholder = (): string => {
  const placeholders = {
    csv: 'name,value\nvariable1,value1\nvariable2,value2',
    txt: 'variable1=value1\nvariable2=value2\nvariable3:value3'
  }
  return placeholders[textFormat.value] || placeholders.csv
}

const getTextInputHelp = (): string => {
  const helps = {
    csv: t('variables.importer.csvTextHelp'),
    txt: t('variables.importer.txtTextHelp')
  }
  return helps[textFormat.value] || helps.csv
}

const parseVariables = (data: unknown, format: 'csv' | 'txt' = 'csv'): Record<string, string> => {
  if (format === 'csv') {
    return parseCsvVariables(data as string)
  } else if (format === 'txt') {
    return parseTxtVariables(data as string)
  }
  throw new Error(t('variables.importer.errors.unsupportedFormat'))
}

// Quoted cells may contain commas, line breaks and doubled quotes, as in the CSV export.
const parseCsvRows = (content: string): string[][] => {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  let quotedLength: number | null = null

  const endCell = () => {
    row.push(quotedLength === null
      ? cell.trim()
      : cell.slice(0, quotedLength) + cell.slice(quotedLength).trimEnd())
    cell = ''
    quotedLength = null
  }

  for (let i = 0; i < content.length; i++) {
    const char = content[i]
    if (inQuotes) {
      if (char !== '"') {
        cell += char
      } else if (content[i + 1] === '"') {
        cell += '"'
        i++
      } else {
        inQuotes = false
        quotedLength = cell.length
      }
    } else if (char === '"' && quotedLength === null && !cell.trim()) {
      cell = ''
      inQuotes = true
    } else if (char === ',') {
      endCell()
    } else if (char === '\n') {
      endCell()
      rows.push(row)
      row = []
    } else {
      cell += char
    }
  }

  // An unclosed quote would swallow the rows after it.
  if (inQuotes) {
    throw new Error(t('variables.importer.errors.parseError'))
  }

  endCell()
  rows.push(row)
  return rows
}

const parseCsvVariables = (content: string): Record<string, string> => {
  const rows = parseCsvRows(content.trim())
  if (rows.length < 2) {
    throw new Error(t('variables.importer.errors.csvMinRows'))
  }
  
  const headers = rows[0].map(h => h.trim().toLowerCase())
  const nameIndex = headers.findIndex(h => ['name', 'key', 'variable'].includes(h))
  const valueIndex = headers.findIndex(h => ['value', 'val'].includes(h))
  
  if (nameIndex === -1 || valueIndex === -1) {
    throw new Error(t('variables.importer.errors.csvRequiredColumns'))
  }
  
  const variables: Record<string, string> = {}
  
  for (const cells of rows.slice(1)) {
    if (cells.length > Math.max(nameIndex, valueIndex)) {
      const name = cells[nameIndex].trim()
      const value = cells[valueIndex]
      if (name && value !== undefined) {
        // 验证变量名格式
        if (!isValidVariableName(name)) {
          throw new Error(t('variables.importer.errors.invalidVariableName', { name }))
        }
        variables[name] = value
      }
    }
  }
  
  return variables
}

const parseTxtVariables = (content: string): Record<string, string> => {
  const variables: Record<string, string> = {}
  const lines = content.trim().split('\n')
  
  for (const line of lines) {
    const trimmedLine = line.trim()
    if (!trimmedLine || trimmedLine.startsWith('#')) continue
    
    const separatorIndex = [
      trimmedLine.indexOf('='),
      trimmedLine.indexOf(':'),
      trimmedLine.indexOf('\t'),
    ].reduce((earliest, idx) => (idx > 0 && (earliest === -1 || idx < earliest) ? idx : earliest), -1)
    
    if (separatorIndex > 0) {
      const name = trimmedLine.substring(0, separatorIndex).trim()
      const value = trimmedLine.substring(separatorIndex + 1).trim()
      if (name) {
        // 验证变量名格式
        if (!isValidVariableName(name)) {
          throw new Error(t('variables.importer.errors.invalidVariableName', { name }))
        }
        variables[name] = value
      }
    }
  }
  
  return variables
}

// 文件处理
const handleBeforeUpload = (data: { file: UploadFileInfo }) => {
  const file = data.file.file
  if (file) {
    handleFile(file)
  }
  return false // 阻止自动上传
}

const handleFile = (file: File) => {
  // Invalidate the previous preview even if the new file fails validation.
  selectedFile.value = null
  previewVariables.value = {}
  importText.value = ''

  const fileExtension = file.name.split('.').pop()?.toLowerCase()
  const supportedTypes = ['csv', 'txt']
  
  if (!supportedTypes.includes(fileExtension || '')) {
    error.value = t('variables.importer.errors.invalidFileType')
    return
  }
  
  if (file.size > 10 * 1024 * 1024) { // 10MB
    error.value = t('variables.importer.errors.fileTooLarge')
    return
  }
  
  selectedFile.value = file
  error.value = ''
  
  const reader = new FileReader()
  reader.onload = (e) => {
    // Selecting another file or switching tabs makes this read obsolete.
    if (selectedFile.value !== file) return
    const content = e.target?.result as string
    importText.value = content
    
    // 根据文件类型设置文本格式
    if (fileExtension === 'csv') {
      textFormat.value = 'csv'
    } else if (fileExtension === 'txt') {
      textFormat.value = 'txt'
    }
    
    // 立即解析并预览变量
    try {
      const variables = parseVariables(content, textFormat.value)
      previewVariables.value = variables
    } catch (_err) {
      error.value = _err instanceof Error ? _err.message : t('variables.importer.errors.parseError')
      previewVariables.value = {}
    }
  }
  reader.onerror = () => {
    if (selectedFile.value !== file) return
    error.value = t('variables.importer.errors.fileReadError')
    selectedFile.value = null
    previewVariables.value = {}
  }
  reader.readAsText(file)
}

// 事件处理
const onAfterLeave = () => {
  emit('cancel')
}

const requestClose = async () => {
  if (isBusy.value || confirmingClose.value) return
  if (importText.value.trim() || selectedFile.value) {
    confirmingClose.value = true
    try {
      const discard = await confirmDialog.warning({
        title: t('common.warning'),
        content: t('workspace.unsavedForm'),
        positiveText: t('common.confirm'),
        negativeText: t('common.cancel'),
      })
      if (!discard) return
    } finally {
      confirmingClose.value = false
    }
  }
  emit('update:show', false)
}

const cancel = () => {
  localVisible.value = false
}

const importVariables = () => {
  if (!canImport.value || isBusy.value) return
  
  try {
    loading.value = true
    error.value = ''
    
    let variables: Record<string, string>
    
    if (activeMethod.value === 'file' && Object.keys(previewVariables.value).length > 0) {
      // 使用已预览的变量
      variables = previewVariables.value
    } else {
      // 从文本解析变量
      variables = parseVariables(importText.value, textFormat.value)
    }
    
    // 过滤掉预定义变量
    const predefinedNames: readonly string[] = PREDEFINED_VARIABLES
    const filteredVariables: Record<string, string> = {}
    
    for (const [name, value] of Object.entries(variables)) {
      if (!predefinedNames.includes(name)) {
        filteredVariables[name] = value
      }
    }
    
    emit('import', filteredVariables)
  } catch (err: unknown) {
    error.value = err instanceof Error ? err.message : t('variables.importer.errors.parseError')
  } finally {
    loading.value = false
  }
}

// Reset only when opening a new mobile import, never on breakpoint changes.
watch(() => props.show, (show) => {
  if (!show || !isCompact.value) return
  importText.value = ''
  selectedFile.value = null
  previewVariables.value = {}
  error.value = ''
})

// 监听方法切换
watch(activeMethod, () => {
  error.value = ''
  selectedFile.value = null
  previewVariables.value = {}
  if (activeMethod.value === 'file') {
    importText.value = ''
    textFormat.value = 'csv'
  }
})

// 监听文本变化，实时解析预览
watch([importText, textFormat], () => {
  if (activeMethod.value === 'text' && importText.value.trim()) {
    try {
      const variables = parseVariables(importText.value, textFormat.value)
      previewVariables.value = variables
      error.value = ''
    } catch (_err) {
      previewVariables.value = {}
      // 不立即显示错误，等用户完成输入
    }
  } else if (activeMethod.value === 'text') {
    previewVariables.value = {}
  }
})
</script>

<style scoped>
:global(.n-card.variable-importer-modal) {
  width: min(600px, 90vw);
}

.import-drop-area {
  padding: var(--ui-space-6);
  text-align: center;
}

.import-drop-area--compact {
  padding: var(--ui-space-3);
}

.import-drop-icon {
  display: block;
  margin: 0 auto var(--ui-space-3);
  color: var(--ui-accent);
}

.import-help {
  color: var(--ui-text-3);
  font-size: var(--ui-text-xs);
}

.import-text-input :deep(textarea) {
  font-family: var(--ui-font-mono);
  font-size: var(--ui-text-sm);
}

.import-preview-section :deep(.import-preview-scroll) {
  max-height: 240px;
}

.import-preview-row {
  padding: var(--ui-space-2) var(--ui-space-3);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-sm);
  background: var(--ui-surface);
}

.import-preview-row + .import-preview-row {
  margin-top: var(--ui-space-1);
}

.import-preview-row:hover {
  border-color: var(--ui-border-strong);
}

.import-actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: var(--ui-space-2);
}

:global(.workspace-compact .mobile-variable-importer .n-form-item-feedback-wrapper) {
  min-height: 0;
}
:global(.workspace-compact .mobile-variable-importer .n-tabs-pane-wrapper) {
  min-width: 0;
}
:global(.workspace-compact .mobile-variable-importer .n-list-item) {
  overflow-wrap: anywhere;
}
</style>
