<template>
  <NAlert
    v-if="saveFailure"
    class="workspace-save-warning"
    type="warning"
    data-testid="workspace-save-warning"
  >
    <div class="workspace-banner-row">
      <span class="workspace-banner-text">
        {{ t(saveFailure[1] === 'conflict' ? 'workspace.sessionConflict' : 'workspace.sessionSaveFailed') }}
      </span>
      <div class="workspace-banner-actions">
        <NButton
          v-if="saveFailure[1] === 'failed'"
          size="tiny"
          :loading="isSaving"
          data-testid="workspace-save-retry"
          @click="emit('retry-save', saveFailure[0])"
        >
          {{ t('common.retry') }}
        </NButton>
        <template v-else>
          <NButton
            size="tiny"
            secondary
            data-testid="workspace-conflict-copy"
            @click="emit('copy-conflict-draft', saveFailure[0])"
          >
            {{ t('workspace.conflictCopyDraft') }}
          </NButton>
          <NButton
            size="tiny"
            type="warning"
            data-testid="workspace-conflict-reload"
            @click="emit('reload-conflict-session', saveFailure[0])"
          >
            {{ t('workspace.conflictReloadLatest') }}
          </NButton>
        </template>
      </div>
    </div>
  </NAlert>

  <NAlert
    v-if="pendingSelection"
    class="workspace-selection-banner"
    type="info"
    :show-icon="false"
    data-testid="pending-selection-banner"
  >
    <div class="workspace-selection-banner__content">
      <div class="workspace-selection-banner__meta">
        <span class="workspace-selection-banner__title">
          {{ t('workspace.selectionReceived', { count: pendingSelection.text.length }) }}
        </span>
        <span class="workspace-selection-banner__preview" :title="pendingSelection.text">
          {{ selectionPreview }}
        </span>
      </div>
      <div class="workspace-banner-actions">
        <NButton
          size="tiny"
          type="primary"
          data-testid="pending-selection-replace"
          @click="emit('replace-selection')"
        >
          {{ t('workspace.selectionReplace') }}
        </NButton>
        <NButton
          size="tiny"
          secondary
          data-testid="pending-selection-append"
          @click="emit('append-selection')"
        >
          {{ t('workspace.selectionAppend') }}
        </NButton>
        <NButton
          size="tiny"
          quaternary
          data-testid="pending-selection-dismiss"
          @click="emit('dismiss-selection')"
        >
          {{ t('workspace.selectionDismiss') }}
        </NButton>
      </div>
    </div>
  </NAlert>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NAlert, NButton } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import type { SubModeKey } from '../../stores/session/sessionKeys'
import type { PendingExtensionAction } from '../../utils/extension-surface'

const props = defineProps<{
  saveFailure?: readonly [SubModeKey, 'failed' | 'conflict'] | undefined
  isSaving?: boolean
  pendingSelection?: PendingExtensionAction | null
}>()

const emit = defineEmits<{
  'retry-save': [key: SubModeKey]
  'copy-conflict-draft': [key: SubModeKey]
  'reload-conflict-session': [key: SubModeKey]
  'replace-selection': []
  'append-selection': []
  'dismiss-selection': []
}>()

const { t } = useI18n()

const selectionPreview = computed(() => {
  const normalized = (props.pendingSelection?.text || '').replace(/\s+/g, ' ').trim()
  if (normalized.length <= 72) return normalized
  return `${normalized.slice(0, 71)}…`
})
</script>

<style scoped>
.workspace-save-warning,
.workspace-selection-banner {
  flex: 0 0 auto;
  margin-bottom: 8px;
}

.workspace-banner-row,
.workspace-selection-banner__content {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.workspace-banner-text {
  flex: 1 1 200px;
  min-width: 0;
}

.workspace-selection-banner__meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 180px;
  min-width: 0;
}

.workspace-selection-banner__title {
  font-size: 12px;
  font-weight: 600;
}

.workspace-selection-banner__preview {
  font-size: 12px;
  opacity: 0.8;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.workspace-banner-actions {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  flex-shrink: 0;
}
</style>
