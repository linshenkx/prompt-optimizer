<template>
  <span v-if="isPromptGardenEnabled && !compact" class="workspace-garden-menu">
    <ThemedTooltip :label="t('common.promptGarden.title')" placement="top">
      <span class="workspace-garden-menu__tooltip-trigger">
        <NDropdown
          trigger="click"
          :options="gardenMenuOptions"
          placement="bottom-end"
          @select="handleGardenSelect"
        >
          <NButton
            type="tertiary"
            size="small"
            ghost
            round
            class="workspace-garden-menu__trigger"
            :disabled="disabled"
            :data-testid="testId"
            :aria-label="t('common.promptGarden.title')"
          >
            <template #icon>
              <NIcon :size="16"><Plant2 /></NIcon>
            </template>
            {{ label || t('common.promptGarden.inspirationTrigger') }}
          </NButton>
        </NDropdown>
      </span>
    </ThemedTooltip>

    <PromptGardenImportDialog
      v-model:show="showPromptGardenImport"
      :title="promptGardenImportDialogTitle"
      :hint="promptGardenImportDialogHint"
      @confirm="handleConfirmPromptGardenImport"
    />
  </span>
</template>

<script setup lang="ts">
import { NButton, NDropdown, NIcon } from 'naive-ui'
import { Sprout as Plant2 } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { usePromptGardenMenu } from '../../composables/common/usePromptGardenMenu'
import PromptGardenImportDialog from './PromptGardenImportDialog.vue'
import ThemedTooltip from './ThemedTooltip.vue'

withDefaults(defineProps<{
  compact?: boolean
  disabled?: boolean
  label?: string
  testId?: string
}>(), {
  compact: false,
  disabled: false,
  label: undefined,
  testId: 'workspace-prompt-garden-menu',
})

const { t } = useI18n()
const {
  isPromptGardenEnabled,
  gardenMenuOptions,
  showPromptGardenImport,
  promptGardenImportDialogTitle,
  promptGardenImportDialogHint,
  handleGardenSelect,
  handleConfirmPromptGardenImport,
} = usePromptGardenMenu()
</script>

<style scoped>
.workspace-garden-menu,
.workspace-garden-menu__tooltip-trigger {
  display: inline-flex;
  align-items: center;
}

.workspace-garden-menu__trigger {
  font-size: var(--ui-text-xs);
}
</style>
