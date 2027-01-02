<template>
  <div
    class="temporary-variable-list"
    :class="{ 'temporary-variable-list--scrollable': Boolean(maxHeight) }"
    :style="maxHeight ? { maxHeight } : undefined"
  >
    <div
      v-for="(varName, index) in variables"
      :key="varName"
      class="temporary-variable-row"
      :style="getRowStyle(index)"
    >
      <div
        class="temporary-variable-meta"
        :style="{
          width: compactMeta ? '128px' : '200px',
          flexShrink: 0,
          display: 'flex',
          flexDirection: 'column',
          gap: '4px',
        }"
      >
        <NInput
          v-if="editingVariableName === varName"
          :value="variableNameDraft"
          size="small"
          :disabled="disabled"
          :placeholder="t('variableExtraction.variableNamePlaceholder')"
          @update:value="emit('update:variableNameDraft', $event)"
          @keydown="emit('name-keydown', $event)"
          @blur="emit('commit-name')"
        />

        <NText
          v-else
          :title="varName"
          :style="{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
            fontSize: '13px',
            lineHeight: '20px',
            maxWidth: '100%',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            cursor: canEditName(varName) ? 'text' : 'default',
          }"
          @dblclick="emit('begin-name-edit', varName)"
        >
          {{ varName }}
        </NText>

        <NTag
          v-if="getSourceLabel(varName)"
          size="small"
          :bordered="false"
          :type="getSourceTagType(varName)"
          :style="{ width: 'fit-content', maxWidth: '100%' }"
        >
          {{ getSourceLabel(varName) }}
        </NTag>
      </div>

      <NInput
        class="temporary-variable-value"
        :value="getDisplayValue(varName)"
        :placeholder="getPlaceholder(varName)"
        size="small"
        type="textarea"
        :autosize="{ minRows: 1, maxRows: 2 }"
        :disabled="disabled"
        :style="{ flex: 1, minWidth: 0 }"
        @update:value="emit('change-value', varName, $event)"
      />

      <div
        class="temporary-variable-actions"
        :style="{
          width: '68px',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: '2px',
        }"
      >
        <NButton
          size="small"
          quaternary
          :disabled="disabled"
          :title="t('test.variables.fullscreenEdit')"
          :aria-label="t('test.variables.fullscreenEdit')"
          @click="emit('open-fullscreen', varName)"
        >
          <NIcon size="16">
            <ArrowsMaximize />
          </NIcon>
        </NButton>

        <NDropdown
          :options="getActionOptions(varName)"
          @select="key => emit('select-action', varName, key)"
        >
          <NButton
            size="small"
            quaternary
            :disabled="disabled || !hasActions(varName)"
            :title="t('common.actions')"
            :aria-label="t('common.actions')"
          >
            <NIcon size="16">
              <DotsVertical />
            </NIcon>
          </NButton>
        </NDropdown>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { NButton, NDropdown, NIcon, NInput, NTag, NText, type DropdownOption } from 'naive-ui'
import { Maximize2 as ArrowsMaximize, EllipsisVertical as DotsVertical } from '@lucide/vue'

const props = withDefaults(defineProps<{
  variables: readonly string[]
  disabled?: boolean
  compactMeta?: boolean
  maxHeight?: string
  editingVariableName: string
  variableNameDraft: string
  canEditName: (name: string) => boolean
  getSourceLabel: (name: string) => string
  getSourceTagType: (name: string) => 'success' | 'default'
  getDisplayValue: (name: string) => string
  getPlaceholder: (name: string) => string
  getActionOptions: (name: string) => DropdownOption[]
  hasActions: (name: string) => boolean
}>(), {
  disabled: false,
  compactMeta: false,
  maxHeight: undefined,
})

const emit = defineEmits<{
  'update:variableNameDraft': [value: string]
  'name-keydown': [event: KeyboardEvent]
  'commit-name': []
  'begin-name-edit': [name: string]
  'change-value': [name: string, value: string]
  'open-fullscreen': [name: string]
  'select-action': [name: string, key: string | number]
}>()

const { t } = useI18n()

const getRowStyle = (index: number) => ({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '8px',
  padding: '6px 0',
  borderBottom: index < props.variables.length - 1 ? '1px solid rgba(128, 128, 128, 0.16)' : 'none',
})
</script>

<style scoped>
.temporary-variable-list {
  display: flex;
  flex-direction: column;
}

.temporary-variable-list--scrollable {
  overflow-y: auto;
  padding-right: 4px;
}
</style>
