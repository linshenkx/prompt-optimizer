<template>
  <!-- Toolbar-docked trigger + floating popover (desktop A1-Slim mode when inside TestWorkspaceLayout) -->
  <Teleport v-if="isToolbarDocked && toolbarTarget" :to="toolbarTarget">
    <NPopover
      v-model:show="popoverOpen"
      trigger="click"
      placement="bottom-end"
      :disabled="isPinned"
      :style="{ width: 'min(520px, 92vw)' }"
    >
      <template #trigger>
        <NButton
          size="small"
          class="test-variables-trigger"
          :type="displayVariables.length > 0 || isPinned ? 'primary' : 'default'"
          :secondary="displayVariables.length > 0 || isPinned"
          :quaternary="displayVariables.length === 0 && !isPinned"
          :disabled="props.disabled"
          data-testid="test-variables-trigger"
          :aria-label="triggerButtonLabel"
          @click="handleTriggerClick"
        >
          <template #icon>
            <NIcon :size="14"><Braces /></NIcon>
          </template>
          <span>{{ triggerButtonLabel }}</span>
        </NButton>
      </template>

      <div class="variables-popover-body" data-testid="test-variables-popover">
        <div class="variables-popover-header">
          <div class="variables-popover-heading">
            <NText strong>{{ t('test.variables.title') }}</NText>
            <NText v-if="displayVariables.length > 0" :depth="3" class="variables-popover-count">
              {{ t('test.variables.tempCount', { count: displayVariables.length }) }}
            </NText>
          </div>
          <NSpace :size="4" align="center">
            <NButton
              v-if="props.showGenerateValues && displayVariables.length > 0"
              size="tiny"
              quaternary
              :loading="props.isGenerating"
              :disabled="props.disabled || props.isGenerating"
              @click="emit('generate-values')"
            >
              {{ props.isGenerating ? t('test.variableValueGeneration.generating') : t('test.variableValueGeneration.generateButton') }}
            </NButton>
            <NButton
              v-if="displayVariables.length > 0"
              size="tiny"
              secondary
              :disabled="props.disabled"
              data-testid="test-variables-pin"
              @click="pinPanel"
            >
              <template #icon><NIcon :size="13"><Pin /></NIcon></template>
              {{ t('test.variables.pin') }}
            </NButton>
            <NDropdown
              v-if="displayVariables.length > 0"
              :options="headerActionOptions"
              @select="handleHeaderActionSelect"
            >
              <NButton
                size="tiny"
                quaternary
                :disabled="props.disabled"
                :aria-label="t('common.actions')"
              >
                {{ t('common.actions') }}
              </NButton>
            </NDropdown>
          </NSpace>
        </div>

        <TemporaryVariableList
          v-if="displayVariables.length > 0"
          :variables="displayVariables"
          :disabled="props.disabled"
          compact-meta
          max-height="340px"
          :editing-variable-name="editingVariableName"
          :variable-name-draft="variableNameDraft"
          :can-edit-name="canEditVariableName"
          :get-source-label="getVariableSourceLabel"
          :get-source-tag-type="getVariableSourceTagType"
          :get-display-value="getVariableDisplayValue"
          :get-placeholder="getVariablePlaceholder"
          :get-action-options="getVariableActionOptions"
          :has-actions="hasVariableActions"
          @update:variable-name-draft="variableNameDraft = $event"
          @name-keydown="handleVariableNameDraftKeydown"
          @commit-name="commitVariableNameChange"
          @begin-name-edit="beginVariableNameEdit"
          @change-value="handleVariableValueChange"
          @open-fullscreen="openValueFullscreenEditor"
          @select-action="handleVariableActionSelect"
        />
        <NText v-else :depth="3" class="variables-popover-empty">
          {{ t('test.variables.noVariables') }}
        </NText>

        <div class="variables-popover-footer">
          <NButton
            size="tiny"
            secondary
            :disabled="props.disabled"
            data-testid="test-variables-popover-add"
            @click="openAddVariableDialog"
          >
            {{ t('test.variables.addVariable') }}
          </NButton>
        </div>
      </div>
    </NPopover>
  </Teleport>

  <!-- Standalone empty bar (only when NOT toolbar-docked: compact mobile or standalone tests) -->
  <div
    v-if="!isToolbarDocked && displayVariables.length === 0"
    :class="compact ? 'compact-empty-variables' : 'empty-variables-bar'"
  >
    <div v-if="!compact" class="empty-variables-summary">
      <span class="ui-panel-title">{{ t('test.variables.title') }}</span>
      <span aria-hidden="true">·</span>
      <span>{{ t('test.variables.noVariables') }}</span>
    </div>
    <NButton quaternary size="small" :disabled="props.disabled" @click="openAddVariableDialog">
      {{ t('test.variables.addVariable') }}
    </NButton>
  </div>

  <!-- Inline card: rendered when standalone with vars, OR when toolbar-docked AND pinned (with capped scroll) -->
  <NCard
    v-else-if="(!isToolbarDocked || isPinned) && displayVariables.length > 0"
    class="temporary-variables-panel"
    :class="{ 'temporary-variables-panel--pinned': isToolbarDocked && isPinned }"
    :title="t('test.variables.title')"
    size="small"
    :bordered="true"
    :style="{ flexShrink: 0 }"
    v-bind="isToolbarDocked && isPinned ? { 'data-testid': 'temporary-variables-pinned-card' } : {}"
  >
    <template #header-extra>
      <NSpace :size="8" align="center">
        <NButton
          v-if="props.showGenerateValues && !compact"
          size="small"
          quaternary
          :loading="props.isGenerating"
          :disabled="props.disabled || props.isGenerating || displayVariables.length === 0"
          @click="emit('generate-values')"
          :aria-label="props.isGenerating ? t('test.variableValueGeneration.generating') : t('test.variableValueGeneration.generateButton')"
        >
          {{ props.isGenerating ? t('test.variableValueGeneration.generating') : t('test.variableValueGeneration.generateButton') }}
        </NButton>

        <NDropdown :options="headerActionOptions" @select="handleHeaderActionSelect">
          <NButton
            size="small"
            quaternary
            :disabled="props.disabled || displayVariables.length === 0"
            :aria-label="t('common.actions')"
          >
            {{ t('common.actions') }}
          </NButton>
        </NDropdown>

        <NButton
          v-if="isToolbarDocked && isPinned"
          size="small"
          secondary
          data-testid="test-variables-unpin"
          @click="unpinPanel"
        >
          <template #icon><NIcon :size="13"><PinOff /></NIcon></template>
          {{ t('test.variables.unpin') }}
        </NButton>
        <NButton
          v-else
          size="small"
          quaternary
          :aria-label="isPanelCollapsed ? t('common.expand') : t('common.collapse')"
          @click="togglePanelCollapsed"
        >
          {{ isPanelCollapsed ? t('common.expand') : t('common.collapse') }}
        </NButton>
      </NSpace>
    </template>

    <template v-if="!isPanelCollapsed || (isToolbarDocked && isPinned)">
      <NSpace vertical :size="8">
        <div class="temporary-variables-subbar">
          <NText :depth="3">
            {{ t('test.variables.tempCount', { count: displayVariables.length }) }}
          </NText>
          <NButton size="small" :disabled="props.disabled" @click="openAddVariableDialog">
            {{ t('test.variables.addVariable') }}
          </NButton>
        </div>

        <TemporaryVariableList
          :variables="displayVariables"
          :disabled="props.disabled"
          :max-height="isToolbarDocked && isPinned ? '196px' : undefined"
          :editing-variable-name="editingVariableName"
          :variable-name-draft="variableNameDraft"
          :can-edit-name="canEditVariableName"
          :get-source-label="getVariableSourceLabel"
          :get-source-tag-type="getVariableSourceTagType"
          :get-display-value="getVariableDisplayValue"
          :get-placeholder="getVariablePlaceholder"
          :get-action-options="getVariableActionOptions"
          :has-actions="hasVariableActions"
          @update:variable-name-draft="variableNameDraft = $event"
          @name-keydown="handleVariableNameDraftKeydown"
          @commit-name="commitVariableNameChange"
          @begin-name-edit="beginVariableNameEdit"
          @change-value="handleVariableValueChange"
          @open-fullscreen="openValueFullscreenEditor"
          @select-action="handleVariableActionSelect"
        />
      </NSpace>
    </template>
  </NCard>

  <!-- Add Variable Modal -->
  <AdaptiveModal
    v-model:show="showAddVariableDialog"
    preset="dialog"
    :title="t('test.variables.addVariable')"
    :positive-text="t('common.confirm')"
    :negative-text="t('common.cancel')"
    :on-positive-click="handleAddVariable"
    :mask-closable="false"
  >
    <NSpace vertical :size="12" style="margin-top: 16px">
      <NFormItem
        :label="t('variableExtraction.variableName')"
        :validation-status="newVariableNameError ? 'error' : undefined"
        :feedback="newVariableNameError"
      >
        <NInput
          v-model:value="newVariableName"
          :placeholder="t('variableExtraction.variableNamePlaceholder')"
          :disabled="props.disabled"
          @input="validateNewVariableName"
        />
      </NFormItem>

      <NFormItem :label="t('variableExtraction.variableValue')">
        <NInput
          v-model:value="newVariableValue"
          :placeholder="t('variableExtraction.variableValuePlaceholder')"
          :disabled="props.disabled"
        />
      </NFormItem>
    </NSpace>
  </AdaptiveModal>

  <FullscreenDialog v-model="showValueFullscreenEditor" :title="t('test.variables.fullscreenEdit')">
    <NFlex vertical :size="12" :style="{ height: '100%', minHeight: 0 }">
      <NText v-if="fullscreenEditorVariableName" :depth="2">
        {{ fullscreenEditorVariableName }}
      </NText>
      <div :style="{ flex: 1, minHeight: 0 }">
        <NInput
          :value="fullscreenEditorValue"
          type="textarea"
          :disabled="props.disabled"
          :placeholder="getVariablePlaceholder(fullscreenEditorVariableName)"
          :autosize="false"
          clearable
          show-count
          style="height: 100%; min-height: 0;"
          @update:value="handleFullscreenValueChange"
        />
      </div>
    </NFlex>
  </FullscreenDialog>
</template>

<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NCard,
  NDropdown,
  NFlex,
  NFormItem,
  NIcon,
  NInput,
  NPopover,
  NSpace,
  NText,
  useDialog,
  type DropdownOption,
} from 'naive-ui'
import { Braces, Pin, PinOff } from '@lucide/vue'
import AdaptiveModal from '../common/AdaptiveModal.vue'
import FullscreenDialog from '../FullscreenDialog.vue'
import TemporaryVariableList from './TemporaryVariableList.vue'
import type { TestVariableManager } from '../../composables/variable/useTestVariableManager'
import { TEST_VARIABLES_TOOLBAR_TARGET_KEY } from '../../composables/variable/testVariablesToolbarContext'

interface Props {
  manager: TestVariableManager
  disabled?: boolean
  compact?: boolean
  showGenerateValues?: boolean
  isGenerating?: boolean
}

type VariableActionKey = 'rename' | 'save-global' | 'delete' | 'generate'
type HeaderActionKey = 'clear-all' | 'generate-values'

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  compact: false,
  showGenerateValues: false,
  isGenerating: false,
})

const emit = defineEmits<{
  (e: 'generate-values', variableName?: string): void
}>()

const { t } = useI18n()
const dialog = useDialog()
const toolbarTargetRef = inject(TEST_VARIABLES_TOOLBAR_TARGET_KEY, null)
const toolbarTarget = computed(() => toolbarTargetRef?.value ?? null)
const isToolbarDocked = computed(() => !props.compact && Boolean(toolbarTarget.value))

const {
  showAddVariableDialog,
  newVariableName,
  newVariableValue,
  newVariableNameError,
  sortedVariables,
  getVariableSource,
  getVariableDisplayValue,
  getVariablePlaceholder,
  validateNewVariableName,
  handleVariableValueChange,
  renameVariable,
  handleAddVariable,
  handleDeleteVariable,
  handleClearAllVariables,
  handleSaveToGlobal,
} = props.manager

const isPanelCollapsed = ref(false)
const popoverOpen = ref(false)
const isPinned = ref(false)
const editingVariableName = ref('')
const variableNameDraft = ref('')
const showValueFullscreenEditor = ref(false)
const fullscreenEditorVariableName = ref('')
const fullscreenEditorValue = ref('')

const displayVariables = computed(() => sortedVariables.value)

const triggerButtonLabel = computed(() => {
  const count = displayVariables.value.length
  if (count === 0) return t('test.variables.title')
  return isPinned.value
    ? t('test.variables.pinnedBadge', { count })
    : t('test.variables.countBadge', { count })
})

const handleTriggerClick = () => {
  if (isPinned.value) {
    isPinned.value = false
    popoverOpen.value = false
  }
}

const pinPanel = () => {
  isPinned.value = true
  popoverOpen.value = false
  isPanelCollapsed.value = false
}

const unpinPanel = () => {
  isPinned.value = false
  popoverOpen.value = false
}

const openAddVariableDialog = () => {
  popoverOpen.value = false
  showAddVariableDialog.value = true
}

const headerActionOptions = computed<DropdownOption[]>(() => [
  ...(props.compact && props.showGenerateValues ? [{
    key: 'generate-values',
    label: t('test.variableValueGeneration.generateButton'),
    disabled: props.disabled || props.isGenerating || displayVariables.value.length === 0,
  }] : []),
  {
    key: 'clear-all',
    label: t('test.variables.clearAll'),
    disabled: props.disabled || displayVariables.value.length === 0,
  },
])

const togglePanelCollapsed = () => {
  isPanelCollapsed.value = !isPanelCollapsed.value
}

const canEditVariableName = (varName: string) =>
  !props.disabled && getVariableSource(varName) === 'test'

const beginVariableNameEdit = (varName: string) => {
  if (!canEditVariableName(varName)) return
  editingVariableName.value = varName
  variableNameDraft.value = varName
}

const cancelVariableNameEdit = () => {
  editingVariableName.value = ''
  variableNameDraft.value = ''
}

const handleVariableNameDraftKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Enter') {
    event.preventDefault()
    commitVariableNameChange()
    return
  }
  if (event.key === 'Escape') {
    event.preventDefault()
    cancelVariableNameEdit()
  }
}

const commitVariableNameChange = () => {
  const currentName = editingVariableName.value
  if (!currentName) return
  const nextName = variableNameDraft.value.trim()
  if (!nextName || nextName === currentName) {
    cancelVariableNameEdit()
    return
  }
  const renamed = renameVariable(currentName, nextName)
  if (renamed) {
    if (fullscreenEditorVariableName.value === currentName) {
      fullscreenEditorVariableName.value = nextName
    }
    cancelVariableNameEdit()
    return
  }
  variableNameDraft.value = currentName
}

const getVariableSourceLabel = (varName: string) => {
  const source = getVariableSource(varName)
  if (source === 'predefined') return t('variableDetection.sourcePredefined')
  if (source === 'global') return t('variableDetection.sourceGlobal')
  return ''
}

const getVariableSourceTagType = (varName: string): 'success' | 'default' =>
  getVariableSource(varName) === 'predefined' ? 'success' : 'default'

const getVariableActionOptions = (varName: string): DropdownOption[] => {
  const source = getVariableSource(varName)
  const options: DropdownOption[] = []
  if (props.showGenerateValues && source === 'test') {
    options.push({
      key: 'generate',
      label: t('test.variableValueGeneration.generateButton'),
      disabled: props.disabled || props.isGenerating,
    })
  }
  if (source === 'test') {
    options.push(
      { key: 'rename', label: t('common.edit'), disabled: props.disabled },
      { key: 'save-global', label: t('test.variables.saveToGlobal'), disabled: props.disabled },
      { key: 'delete', label: t('test.variables.delete'), disabled: props.disabled },
    )
  }
  return options
}

const hasVariableActions = (varName: string) => getVariableActionOptions(varName).length > 0

const handleVariableActionSelect = (varName: string, actionKey: string | number) => {
  if (props.disabled) return
  const action = String(actionKey) as VariableActionKey
  switch (action) {
    case 'generate':
      emit('generate-values', varName)
      break
    case 'rename':
      beginVariableNameEdit(varName)
      break
    case 'save-global':
      handleSaveToGlobal(varName)
      break
    case 'delete':
      handleDeleteVariable(varName)
      if (fullscreenEditorVariableName.value === varName) showValueFullscreenEditor.value = false
      if (editingVariableName.value === varName) cancelVariableNameEdit()
      break
  }
}

const showClearAllConfirm = () => {
  popoverOpen.value = false
  dialog.warning({
    title: t('common.warning'),
    content: t('test.variables.clearAllConfirm', { count: displayVariables.value.length }),
    positiveText: t('common.confirm'),
    negativeText: t('common.cancel'),
    onPositiveClick: () => {
      cancelVariableNameEdit()
      handleClearAllVariables()
    },
  })
}

const handleHeaderActionSelect = (actionKey: string | number) => {
  const action = String(actionKey) as HeaderActionKey
  if (props.disabled || displayVariables.value.length === 0) return
  if (action === 'generate-values' && props.compact && props.showGenerateValues && !props.isGenerating) {
    emit('generate-values')
  } else if (action === 'clear-all') {
    showClearAllConfirm()
  }
}

const openValueFullscreenEditor = (varName: string) => {
  popoverOpen.value = false
  fullscreenEditorVariableName.value = varName
  fullscreenEditorValue.value = getVariableDisplayValue(varName)
  showValueFullscreenEditor.value = true
}

const handleFullscreenValueChange = (value: string) => {
  fullscreenEditorValue.value = value
  if (!fullscreenEditorVariableName.value) return
  handleVariableValueChange(fullscreenEditorVariableName.value, value)
}

watch(showValueFullscreenEditor, (visible) => {
  if (visible) return
  fullscreenEditorVariableName.value = ''
  fullscreenEditorValue.value = ''
})

watch(displayVariables, (variableNames) => {
  if (variableNames.length === 0 && isPinned.value) {
    isPinned.value = false
  }
  if (editingVariableName.value && !variableNames.includes(editingVariableName.value)) {
    cancelVariableNameEdit()
  }
  if (fullscreenEditorVariableName.value && !variableNames.includes(fullscreenEditorVariableName.value)) {
    showValueFullscreenEditor.value = false
  }
})
</script>

<style scoped>
.empty-variables-bar {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: space-between;
  gap: var(--ui-space-2);
  min-height: 46px;
  box-sizing: border-box;
  padding: var(--ui-space-1) var(--ui-space-3);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-lg);
  background: var(--ui-surface);
}
.empty-variables-summary {
  display: flex;
  align-items: baseline;
  gap: var(--ui-space-2);
  color: var(--ui-text-2);
  font-size: var(--ui-text-sm);
}
.temporary-variables-subbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.variables-popover-body {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.variables-popover-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid var(--ui-divider);
}
.variables-popover-heading {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.variables-popover-count {
  font-size: var(--ui-text-xs);
}
.variables-popover-empty {
  padding: 12px 0;
  font-size: var(--ui-text-sm);
}
.variables-popover-footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--ui-divider);
}
</style>
