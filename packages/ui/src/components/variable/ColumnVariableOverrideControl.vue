<template>
  <NPopover
    v-if="variableNames.length > 0"
    trigger="click"
    placement="bottom-start"
    :style="{ width: 'min(320px, 90vw)' }"
  >
    <template #trigger>
      <button
        type="button"
        class="col-var-override-trigger"
        :class="{ 'col-var-override-trigger--active': activeEntries.length > 0 }"
        :disabled="disabled"
        :data-testid="`${testId}-trigger`"
        :aria-label="triggerAriaLabel"
      >
        <SlidersHorizontal :size="12" aria-hidden="true" />
        <span v-if="activeEntries.length > 0" class="col-var-override-trigger__text" :data-testid="`${testId}-badge`">
          {{ badgeLabel }}
        </span>
        <span v-else class="col-var-override-trigger__text">
          {{ t('test.columnOverrides.action') }}
        </span>
      </button>
    </template>

    <div class="col-var-override-popover" :data-testid="`${testId}-popover`">
      <div class="col-var-override-popover__header">
        <NText strong class="col-var-override-popover__title">
          {{ t('test.columnOverrides.title', { column: columnLabel }) }}
        </NText>
        <NButton
          v-if="activeEntries.length > 0"
          text
          size="tiny"
          type="primary"
          :disabled="disabled"
          :data-testid="`${testId}-reset`"
          @click="emit('reset')"
        >
          <template #icon><RotateCcw :size="12" /></template>
          {{ t('test.columnOverrides.reset') }}
        </NButton>
      </div>
      <NText depth="3" class="col-var-override-popover__hint">
        {{ t('test.columnOverrides.hint') }}
      </NText>
      <div class="col-var-override-popover__list">
        <div v-for="name in variableNames" :key="name" class="col-var-override-row">
          <div class="col-var-override-row__head">
            <code class="col-var-override-row__name">{{ formatToken(name) }}</code>
            <NTag
              size="tiny"
              :bordered="false"
              :type="isOverridden(name) ? 'warning' : 'default'"
            >
              {{ isOverridden(name) ? t('test.columnOverrides.overridden') : t('test.columnOverrides.inherited') }}
            </NTag>
          </div>
          <NInput
            size="small"
            clearable
            :disabled="disabled"
            :value="overrideValue(name)"
            :placeholder="sharedPlaceholder(name)"
            :data-testid="`${testId}-input-${name}`"
            @update:value="val => emit('update', name, val)"
          />
        </div>
      </div>
    </div>
  </NPopover>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NButton, NInput, NPopover, NTag, NText } from 'naive-ui'
import { RotateCcw, SlidersHorizontal } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import {
  formatOverrideEntriesSummary,
  getActiveOverrideEntries,
} from '../../composables/workspaces/useColumnVariableOverrides'

const props = withDefaults(defineProps<{
  columnLabel: string
  variableNames: readonly string[]
  sharedVariables: Record<string, string>
  overrides?: Record<string, string>
  disabled?: boolean
  testId?: string
}>(), {
  overrides: undefined,
  disabled: false,
  testId: 'column-var-override',
})

const emit = defineEmits<{
  update: [name: string, value: string]
  reset: []
}>()

const { t } = useI18n()

const activeEntries = computed(() => getActiveOverrideEntries(props.overrides, props.variableNames))
const badgeLabel = computed(() => formatOverrideEntriesSummary(activeEntries.value))
const triggerAriaLabel = computed(() =>
  activeEntries.value.length > 0
    ? t('test.columnOverrides.badgeAria', { column: props.columnLabel, count: activeEntries.value.length })
    : t('test.columnOverrides.actionAria', { column: props.columnLabel }),
)

const isOverridden = (name: string) =>
  Boolean(props.overrides && Object.prototype.hasOwnProperty.call(props.overrides, name) && props.overrides[name].trim() !== '')

const overrideValue = (name: string) => (isOverridden(name) ? props.overrides![name] : '')

const sharedPlaceholder = (name: string) => {
  const inherited = props.sharedVariables[name]
  return inherited
    ? t('test.columnOverrides.inheritPlaceholder', { value: inherited })
    : t('test.columnOverrides.emptyPlaceholder')
}

const formatToken = (name: string) => `{{${name}}}`
</script>

<style scoped>
.col-var-override-trigger {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  min-width: 0;
  min-height: 22px;
  padding: 2px 7px;
  border: 1px dashed var(--ui-border-strong);
  border-radius: var(--ui-radius-pill);
  background: transparent;
  color: var(--ui-text-2);
  font: inherit;
  font-size: 11px;
  line-height: 1.35;
  cursor: pointer;
  transition: border-color var(--ui-duration-fast), background-color var(--ui-duration-fast), color var(--ui-duration-fast);
}

.col-var-override-trigger:hover:not(:disabled) {
  border-color: var(--ui-accent);
  color: var(--ui-accent);
  background: var(--ui-accent-soft);
}

.col-var-override-trigger--active {
  border-style: solid;
  border-color: var(--ui-accent);
  background: var(--ui-accent-soft);
  color: var(--ui-accent);
  font-weight: 600;
}

.col-var-override-trigger:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.col-var-override-trigger__text {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.col-var-override-popover {
  display: grid;
  gap: 8px;
}

.col-var-override-popover__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.col-var-override-popover__title {
  font-size: 12.5px;
}

.col-var-override-popover__hint {
  font-size: 11.5px;
  line-height: 1.4;
}

.col-var-override-popover__list {
  display: grid;
  gap: 8px;
  max-height: 260px;
  overflow-y: auto;
}

.col-var-override-row {
  display: grid;
  gap: 4px;
}

.col-var-override-row__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.col-var-override-row__name {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 11.5px;
  color: var(--ui-text-1);
}
</style>
