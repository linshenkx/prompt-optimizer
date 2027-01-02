<template>
  <Teleport
    v-if="!compact"
    defer
    to="#desktop-workspace-tools"
    :disabled="!canTeleportDesktop"
  >
    <div class="workspace-utility-desktop-group">
      <ThemedTooltip :label="t('common.clearContent')" placement="bottom">
        <NButton
          class="workspace-clear-button"
          size="small"
          quaternary
          :disabled="disabled"
          :data-testid="testId"
          :aria-label="t('common.clearContent')"
          title=""
          @click="showClearConfirm = true"
        >
          <template #icon>
            <NIcon :size="15">
              <Eraser />
            </NIcon>
          </template>
          <span class="workspace-clear-button__label">{{ t('common.clearShort') }}</span>
        </NButton>
      </ThemedTooltip>

      <ThemedTooltip v-if="extraActions.length > 0" :label="t('common.workspaceTools')" placement="bottom">
        <span class="workspace-utility-menu-trigger">
          <NDropdown
            trigger="click"
            :options="extraActions"
            placement="bottom-end"
            @select="handleExtraSelect"
          >
            <NButton
              class="workspace-utility-button"
              size="small"
              quaternary
              circle
              :disabled="disabled"
              :aria-label="t('common.workspaceTools')"
              title=""
            >
              <template #icon>
                <NIcon :size="16">
                  <DotsVertical />
                </NIcon>
              </template>
            </NButton>
          </NDropdown>
        </span>
      </ThemedTooltip>
    </div>
  </Teleport>

  <div v-else class="workspace-utility-button-column workspace-utility-button-column--docked">
    <SourceAssetBadge
      v-if="source"
      :source="source"
      button-size="small"
      button-variant="quaternary"
      button-class="workspace-utility-button"
    />

    <ThemedTooltip :label="t('common.workspaceTools')" placement="left">
      <span class="workspace-utility-menu-trigger">
        <NDropdown
          v-model:show="mobileMenuVisible"
          trigger="click"
          :options="compactMenuOptions"
          placement="bottom-end"
          @select="handleCompactSelect"
        >
          <NButton
            class="workspace-utility-button"
            size="small"
            quaternary
            circle
            :disabled="disabled"
            :data-testid="testId"
            :aria-label="t('common.workspaceTools')"
            title=""
          >
            <template #icon>
              <NIcon :size="16">
                <DotsVertical />
              </NIcon>
            </template>
          </NButton>
        </NDropdown>
      </span>
    </ThemedTooltip>
  </div>

  <NModal
    v-model:show="showClearConfirm"
    preset="dialog"
    :title="t('common.clearContent')"
    :positive-text="t('common.confirm')"
    :negative-text="t('common.cancel')"
    :positive-button-props="{ type: 'error' }"
    :show-icon="false"
    :mask-closable="false"
    :on-positive-click="handleConfirmClear"
  >
    <div class="workspace-clear-content-confirm">
      <div class="workspace-clear-content-confirm-row">
        <strong>{{ t('common.clearContentWillLabel') }}</strong>
        <span>{{ t('common.clearContentWill') }}</span>
      </div>
      <div class="workspace-clear-content-confirm-row">
        <strong>{{ t('common.clearContentKeepLabel') }}</strong>
        <span>{{ t('common.clearContentKeep') }}</span>
      </div>
    </div>
  </NModal>

  <PromptGardenImportDialog
    v-if="compact"
    v-model:show="showPromptGardenImport"
    :title="promptGardenImportDialogTitle"
    :hint="promptGardenImportDialogHint"
    @confirm="handleConfirmPromptGardenImport"
  />
</template>

<script setup lang="ts">
import { computed, h, onMounted, ref } from 'vue'
import { NButton, NDropdown, NIcon, NModal, type DropdownOption } from 'naive-ui'
import { Eraser, EllipsisVertical as DotsVertical } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { usePromptGardenMenu } from '../../composables/common/usePromptGardenMenu'
import SourceAssetBadge from '../source/SourceAssetBadge.vue'
import PromptGardenImportDialog from './PromptGardenImportDialog.vue'
import ThemedTooltip from './ThemedTooltip.vue'
import type { SourceAssetRef } from '../../utils/source-asset'

const props = withDefaults(defineProps<{
  compact?: boolean
  docked?: boolean
  disabled?: boolean
  testId?: string
  source?: SourceAssetRef | null
  actions?: DropdownOption[]
}>(), {
  compact: false,
  docked: true,
  disabled: false,
  testId: undefined,
  source: null,
  actions: undefined,
})

const emit = defineEmits<{
  clear: []
  action: [key: string]
}>()

const { t } = useI18n()
const showClearConfirm = ref(false)
const mobileMenuVisible = ref(false)
const canTeleportDesktop = ref(false)

const {
  isPromptGardenEnabled,
  gardenMenuOptions,
  showPromptGardenImport,
  promptGardenImportDialogTitle,
  promptGardenImportDialogHint,
  handleGardenSelect,
  handleConfirmPromptGardenImport,
} = usePromptGardenMenu()

onMounted(() => {
  canTeleportDesktop.value = typeof document !== 'undefined' && Boolean(document.querySelector('#desktop-workspace-tools'))
})

const extraActions = computed<DropdownOption[]>(() => props.actions ?? [])

const compactMenuOptions = computed<DropdownOption[]>(() => [
  ...(isPromptGardenEnabled.value
    ? [...gardenMenuOptions.value, { type: 'divider' as const, key: 'garden-divider' }]
    : []),
  ...extraActions.value,
  {
    key: 'clear-content',
    label: t('common.clearContent'),
    icon: () => h(NIcon, null, { default: () => h(Eraser) }),
    renderLabel: () => h(
      'span',
      { style: { color: 'var(--n-color-error)' } },
      t('common.clearContent'),
    ),
  },
])

const handleExtraSelect = (key: string) => {
  if (extraActions.value.some(action => action.key === key)) {
    emit('action', key)
  }
}

const handleCompactSelect = (key: string) => {
  if (key === 'clear-content') {
    showClearConfirm.value = true
  } else if (extraActions.value.some(action => action.key === key)) {
    emit('action', key)
  } else {
    handleGardenSelect(key)
  }
}

const handleConfirmClear = () => {
  emit('clear')
}
</script>

<style scoped>
.workspace-utility-desktop-group {
  display: inline-flex;
  align-items: center;
  gap: var(--ui-space-1);
}

.workspace-utility-button-column {
  display: flex;
  flex-direction: row;
  gap: var(--ui-space-1);
  align-items: center;
}

.workspace-utility-menu-trigger {
  display: inline-flex;
}

.workspace-clear-button {
  color: var(--ui-text-2);
  font-size: var(--ui-text-xs);
  padding: 0 8px;
}

.workspace-clear-button:hover:not(:disabled) {
  color: var(--ui-error);
  background: var(--ui-error-soft);
}

.workspace-clear-button__label {
  white-space: nowrap;
}

@media (max-width: 1420px) {
  .workspace-clear-button {
    padding: 0 6px;
  }

  .workspace-clear-button__label {
    display: none;
  }

  .workspace-clear-button :deep(.n-button__icon) {
    margin-right: 0;
  }
}

.workspace-utility-button,
:deep(.workspace-utility-button) {
  color: var(--n-text-color-3);
  border: 1px solid transparent;
  background: transparent;
  box-shadow: none;
}

.workspace-utility-button:hover,
:deep(.workspace-utility-button:hover) {
  color: var(--n-primary-color);
  border-color: color-mix(in srgb, var(--n-primary-color) 24%, transparent);
  background: color-mix(in srgb, var(--n-primary-color) 8%, transparent);
}

.workspace-clear-content-confirm {
  display: grid;
  gap: 8px;
  max-width: 360px;
  line-height: 1.5;
}

.workspace-clear-content-confirm-row {
  display: flex;
  gap: 4px;
  align-items: flex-start;
}

.workspace-clear-content-confirm-row strong {
  flex: none;
  color: var(--n-text-color-1);
  font-weight: 600;
}

.workspace-clear-content-confirm-row span {
  color: var(--n-text-color-2);
}
</style>
