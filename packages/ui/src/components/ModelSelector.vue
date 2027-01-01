<template>
  <div class="model-selector">
    <NPopover v-model:show="open" trigger="click" :placement="menuPlacement" :show-arrow="false"
      :disabled="disabled" :theme-overrides="{ padding: '0', borderRadius: 'var(--ui-radius-lg)', color: 'var(--ui-surface)' }">
      <template #trigger>
        <button v-bind="$attrs" ref="trigger" type="button" class="text-model-selector"
          :class="{ 'text-model-selector--small': size === 'small', 'text-model-selector--with-detail': !!$slots['selection-detail'], 'has-shared-model-name': sharedModelName, 'is-open': open }"
          :disabled="disabled" :aria-expanded="open" aria-haspopup="dialog"
          :aria-label="triggerLabel" :title="selectionTitle"
          @focus="emit('focus')" @keydown.down.prevent="showFromKeyboard" @keydown.esc="close">
          <span v-if="selectedLabel" class="text-model-selector__value">
            <span class="text-model-selector__name">{{ selectedLabel }}</span>
            <span v-if="selectedConfig && selectedConfig !== selectedLabel" class="text-model-selector__separator">·</span>
            <span v-if="selectedConfig && selectedConfig !== selectedLabel" class="text-model-selector__config">{{ selectedConfig }}</span>
          </span>
          <span v-else class="text-model-selector__placeholder">{{ placeholder || t('model.select.placeholder') }}</span>
          <span v-if="selectedLabel && $slots['selection-detail']" class="text-model-selector__detail"><slot name="selection-detail" /></span>
          <ChevronDown class="text-model-selector__chevron" :size="14" :class="{ rotated: open }" />
        </button>
      </template>
      <section ref="menu" class="text-model-menu" :style="{ '--selector-list-height': listHeight + 'px' }" role="dialog" :aria-label="ariaLabel || t('model.selector.choose')"
        @keydown="navigate">
        <div class="text-model-menu__search" data-header>
          <NButton v-if="expanded" quaternary size="small" :aria-label="t('model.selector.back')" @click="expanded = ''; query = ''">
            <template #icon><ArrowLeft /></template>
          </NButton>
          <NInput ref="searchInput" :theme-overrides="searchTheme" v-model:value="query" clearable size="small" :placeholder="t('model.selector.search')"
            :input-props="{ 'aria-label': t('model.selector.search') }">
            <template #prefix><Search :size="15" /></template>
          </NInput>
        </div>
        <div class="text-model-menu__list">
          <span v-if="loading" class="text-model-menu__status" role="status">{{ t('model.selector.loading') }}</span>
          <section v-for="group in visibleGroups" :key="group.value" class="text-model-menu__group"
            :aria-label="group.label" :data-config-id="group.value">
            <div class="text-model-menu__heading">
              <span>{{ group.label }}</span>
              <span v-if="showModelTypes && group.kind" class="text-model-menu__kind"><component :is="kindIcon(group.kind)" :size="13" aria-hidden="true" />{{ kindLabel(group.kind) }}</span>
              <button v-if="group.configurable" type="button" class="text-model-menu__configure"
                :aria-label="t('model.selector.manage') + ' ' + group.label"
                @click="configure(group.value)">{{ t('model.selector.configuration') }}</button>
            </div>
            <button v-for="model in group.visible" :key="model.value" type="button" data-model-choice
              class="text-model-menu__choice" :class="{ 'is-selected': modelValue === model.value }"
              :aria-pressed="modelValue === model.value"
              :title="model.label + ' · ' + group.label"
              :disabled="model.disabled" @click="choose(model.value)">
              <span>{{ model.label }}</span><Check v-if="modelValue === model.value" :size="15" />
            </button>
            <button v-if="group.hidden > 0" type="button" class="text-model-menu__more"
              @click="expanded = group.value">{{ t('model.selector.more', { count: group.hidden }) }}<ChevronRight :size="13" /></button>
            <span v-if="group.loading" role="status" class="text-model-menu__status">{{ t('model.selector.loading') }}</span>
            <button v-else-if="group.failed" type="button" class="text-model-menu__status"
              @click="emit('retry', group.value)">{{ t('model.selector.retry') }}</button>
          </section>
          <button v-if="customValue" type="button" data-model-choice class="text-model-menu__choice" @click="choose(customValue)">{{ t('model.selector.useCustom', { model: customValue }) }}</button>
          <div v-if="!visibleGroups.length && !customValue" role="status" class="text-model-menu__empty">{{ t('model.selector.empty') }}</div>
        </div>
        <div v-if="hasPopoverParameters() || (clearable && modelValue) || showConfigAction" data-action>
          <div v-if="hasPopoverParameters()" class="text-model-menu__parameters"><slot name="parameters" /></div>
          <footer v-if="(clearable && modelValue) || showConfigAction" class="text-model-menu__footer">
            <button v-if="clearable && modelValue" type="button" @click="choose('')">{{ clearLabel || t('model.selector.clear') }}</button>
            <button v-if="showConfigAction" type="button" class="text-model-menu__manage" @click="configure()">{{ configActionLabel || t('model.selector.manage') }}</button>
          </footer>
        </div>
      </section>
    </NPopover>
    <div v-if="parameterPlacement === 'inline' && $slots.parameters" class="model-selector__inline-parameters">
      <slot name="parameters" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useSlots, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, NPopover } from 'naive-ui'
import { ArrowLeft, Check, ChevronDown, ChevronRight, Film, Image as ImageIcon, MessageSquareText, Search } from '@lucide/vue'
import { useSelectMenuViewport } from '../composables/ui/useSelectMenuViewport'
import type { ModelSelectorGroup, ModelSelectorKind } from '../types/model-selector'

defineOptions({ inheritAttrs: false })
const props = withDefaults(defineProps<{
  modelValue?: string
  groups: ModelSelectorGroup[]
  selectedConfig?: string
  selectedLabel?: string
  parameterPlacement?: 'popover' | 'inline'
  disabled?: boolean
  size?: 'small' | 'medium' | 'large'
  placeholder?: string
  ariaLabel?: string
  showModelTypes?: boolean
  showConfigAction?: boolean
  configActionLabel?: string
  clearable?: boolean
  clearLabel?: string
  allowCustom?: boolean
  loading?: boolean
}>(), { modelValue: '', disabled: false, size: 'medium', parameterPlacement: 'popover' })
const emit = defineEmits<{
  'update:modelValue': [value: string]; 'update:show': [value: boolean]; focus: []
  config: [id?: string]; retry: [id: string]
}>()
const { t } = useI18n()
const open = ref(false)
const query = ref('')
const expanded = ref('')
const trigger = ref<HTMLButtonElement>()
const searchInput = ref<InstanceType<typeof NInput>>()
const menu = ref<HTMLElement>()
const slots = useSlots()
const hasPopoverParameters = () => props.parameterPlacement === 'popover' && !!slots.parameters
// The shared surface must also fit the visual viewport above an on-screen keyboard.
const viewport = useSelectMenuViewport({
  show: open, isCompact: ref(true), getTrigger: () => trigger.value || null,
  getMenu: () => menu.value || null, getPlacement: () => 'bottom-start',
  get maxHeight() { return hasPopoverParameters() ? 640 : 320 },
})
const menuPlacement = computed(() => viewport.layout.value?.placement || 'bottom-start')
const listHeight = computed(() => Math.min(340, viewport.layout.value?.bodyMaxHeight ?? 340))
const selectedKind = computed(() => props.groups.find(group => group.choices.some(choice => choice.value === props.modelValue))?.kind)
const kindLabel = (kind: ModelSelectorKind) => t(`model.selector.${kind === 'video' ? 'videoGeneration' : kind === 'image' ? 'imageGeneration' : 'textGeneration'}`)
const kindIcon = (kind?: ModelSelectorKind) => kind === 'video' ? Film : kind === 'image' ? ImageIcon : MessageSquareText
const selectionTitle = computed(() => [props.showModelTypes && selectedKind.value ? kindLabel(selectedKind.value) : '', props.selectedLabel, props.selectedConfig].filter(Boolean).join(' · '))
const sharedModelName = computed(() => !!props.selectedLabel && props.groups.filter(group =>
  group.choices.some(model => model.label === props.selectedLabel)).length > 1)
const triggerLabel = computed(() => [props.ariaLabel || t('model.selector.choose'), ...(props.showModelTypes && selectedKind.value ? [kindLabel(selectedKind.value), props.selectedLabel] : [])].filter(Boolean).join(' · '))
const searchTheme = {
  color: 'var(--ui-surface)',
  colorFocus: 'var(--ui-surface)',
  textColor: 'var(--ui-text-1)',
  placeholderColor: 'var(--ui-text-3)',
  borderRadius: 'var(--ui-radius-sm)',
  border: '1px solid var(--ui-border)',
  borderFocus: '1px solid var(--ui-accent)',
  boxShadowFocus: 'var(--ui-focus-ring)',
}
const visibleGroups = computed(() => props.groups.flatMap(group => {
  if (expanded.value && group.value !== expanded.value) return []
  const search = query.value.trim().toLocaleLowerCase()
  const matches = search ? group.choices.filter(choice =>
    [group.label, group.searchText, props.showModelTypes && group.kind ? kindLabel(group.kind) : '', choice.label, choice.value, choice.searchText].join(' ').toLocaleLowerCase().includes(search)
  ) : group.choices
  if (!matches.length && (search || (!group.loading && !group.failed))) return []
  const visible = expanded.value ? matches : matches.slice(0, 3)
  return [{ ...group, visible, hidden: matches.length - visible.length }]
}))
const customValue = computed(() => {
  const value = query.value.trim()
  return props.allowCustom && value && !props.groups.some(group => group.choices.some(choice => choice.value === value)) ? value : ''
})
async function onShow(show: boolean) {
  emit('update:show', show)
  if (!show) return
  query.value = ''
  expanded.value = ''
  emit('focus')
  await nextTick()
  if (open.value) {
    resetListScroll()
    searchInput.value?.focus()
  }
}
function resetListScroll() {
  const list = menu.value?.querySelector('.text-model-menu__list')
  if (list) list.scrollTop = 0
}
watch([query, expanded], resetListScroll, { flush: 'post' })
watch(open, onShow)
function showFromKeyboard() {
  if (!props.disabled) open.value = true
}
function close() { open.value = false; trigger.value?.focus() }
function choose(value: string) {
  if (props.disabled) return
  emit('update:modelValue', value)
  close()
}
async function configure(id?: string) {
  open.value = false
  await nextTick()
  emit('config', id)
}
function navigate(event: KeyboardEvent) {
  if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return }
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
  if (event.target instanceof Element && event.target.closest('.text-model-menu__parameters')) return
  const buttons = Array.from((event.currentTarget as HTMLElement).querySelectorAll<HTMLButtonElement>('button[data-model-choice]:not(:disabled)'))
  if (!buttons.length) return
  event.preventDefault()
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement)
  const next = event.key === 'ArrowDown' ? (current + 1) % buttons.length : (current <= 0 ? buttons.length - 1 : current - 1)
  buttons[next]?.focus()
}
watch(() => props.disabled, disabled => { if (disabled) open.value = false })
</script>
<style scoped>
.model-selector {
  width: 100%;
  min-width: 0;
}

.model-selector__inline-parameters {
  margin-block-start: var(--ui-space-2);
}

.text-model-selector {
  display: flex;
  align-items: center;
  gap: var(--ui-space-2);
  width: 100%;
  min-width: 0;
  height: 34px;
  padding-inline: var(--ui-space-3);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-md);
  background: var(--ui-surface);
  color: var(--ui-text-1);
  font: inherit;
  font-size: var(--ui-text-base);
  text-align: start;
  cursor: pointer;
  container-type: inline-size;
}

.text-model-selector--small {
  height: 28px;
  gap: 6px;
  padding-inline: var(--ui-space-2);
  border-radius: var(--ui-radius-sm);
  font-size: var(--ui-text-sm);
}

@container (max-width: 190px) {
  .text-model-selector:not(.has-shared-model-name) :is(.text-model-selector__config, .text-model-selector__separator) { display: none; }
}
@container (max-width: 240px) {
  .text-model-selector .text-model-selector__detail { display: none; }
}
@container (max-width: 360px) {
  .text-model-selector--with-detail:not(.has-shared-model-name) :is(.text-model-selector__config, .text-model-selector__separator) { display: none; }
}

.text-model-selector:hover:not(:disabled) {
  background: var(--ui-surface-subtle);
  border-color: var(--ui-border-strong);
}

.text-model-selector:focus-visible,
.text-model-selector.is-open {
  outline: 2px solid var(--ui-accent);
  outline-offset: 1px;
}

.text-model-selector:disabled,
.text-model-menu__choice:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.text-model-selector__value {
  display: flex;
  align-items: baseline;
  gap: var(--ui-space-1);
  flex: 1;
  min-width: 0;
  white-space: nowrap;
}

.text-model-selector__config,
.text-model-selector__detail,
.text-model-selector__name,
.text-model-selector__placeholder,
.text-model-menu__heading > :first-child,
.text-model-menu__choice > span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.text-model-selector__config {
  flex: 0 1 auto;
  max-width: 42%;
  color: var(--ui-text-2);
}

.text-model-selector__name,
.text-model-selector__placeholder,
.text-model-menu__heading > :first-child {
  flex: 1;
  min-width: 0;
}

.text-model-selector__name { font-weight: 500; }
.text-model-selector__separator,
.text-model-selector__placeholder,
.text-model-selector__chevron { color: var(--ui-text-3); }

.text-model-selector__detail {
  flex: 0 1 auto;
  min-width: 0;
  max-width: 38%;
  color: var(--ui-text-2);
  font-size: var(--ui-text-xs);
}

.text-model-selector__detail:empty {
  display: none;
}

.text-model-selector__chevron,
.text-model-menu__choice > svg { flex: none; }
.text-model-selector__chevron.rotated { transform: rotate(180deg); }

.text-model-menu {
  width: min(360px, calc(100vw - 32px));
  color: var(--ui-text-1);
  font-size: var(--ui-text-sm);
}

.text-model-menu__search,
.text-model-menu__footer {
  display: flex;
  align-items: center;
  gap: var(--ui-space-2);
  padding: var(--ui-space-2) var(--ui-space-3);
  background: var(--ui-surface-subtle);
}

.text-model-menu__search {
  border-radius: var(--ui-radius-lg) var(--ui-radius-lg) 0 0;
  border-bottom: 1px solid var(--ui-divider);
}

.text-model-menu__list {
  box-sizing: border-box;
  max-height: min(var(--selector-list-height), 50vh);
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: var(--ui-space-1);
}

.text-model-menu__group + .text-model-menu__group {
  margin-top: var(--ui-space-1);
  padding-top: var(--ui-space-1);
  border-top: 1px solid var(--ui-divider);
}

.text-model-menu__heading {
  display: flex;
  align-items: center;
  gap: var(--ui-space-2);
  padding: var(--ui-space-1) var(--ui-space-2);
  color: var(--ui-text-2);
  font-size: var(--ui-text-xs);
}

.text-model-menu__heading > :first-child { font-weight: 600; }

.text-model-menu__kind {
  display: inline-flex;
  align-items: center;
  flex: none;
  gap: var(--ui-space-1);
  white-space: nowrap;
  color: var(--ui-text-3);
}

.text-model-menu__configure,
.text-model-menu__more,
.text-model-menu__status,
.text-model-menu__footer button,
.text-model-menu__choice {
  border: 0;
  border-radius: var(--ui-radius-sm);
  background: none;
  color: inherit;
  font: inherit;
}

.text-model-menu__configure,
.text-model-menu__more,
.text-model-menu__footer button,
button.text-model-menu__status,
.text-model-menu__choice {
  cursor: pointer;
}

.text-model-menu__configure {
  flex: none;
  padding: var(--ui-space-1);
  color: var(--ui-accent);
}

.text-model-menu__choice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ui-space-3);
  width: 100%;
  min-height: 32px;
  padding: var(--ui-space-1) var(--ui-space-2);
  text-align: start;
}

.text-model-menu__configure:hover,
.text-model-menu__choice:hover:not(:disabled),
.text-model-menu__more:hover,
button.text-model-menu__status:hover,
.text-model-menu__footer button:hover {
  background: var(--ui-surface-hover);
}

.text-model-menu__choice.is-selected,
.text-model-menu__choice.is-selected:hover:not(:disabled) {
  background: var(--ui-accent-soft);
  color: var(--ui-accent);
  font-weight: 600;
}

.text-model-menu button:focus-visible {
  outline: 2px solid var(--ui-accent);
  outline-offset: -2px;
}

.text-model-menu__more,
.text-model-menu__status,
.text-model-menu__footer button {
  display: inline-flex;
  align-items: center;
  gap: var(--ui-space-1);
  padding: var(--ui-space-1) var(--ui-space-2);
  color: var(--ui-text-2);
  font-size: var(--ui-text-xs);
}

.text-model-menu__footer {
  justify-content: flex-end;
  flex-wrap: wrap;
  border-top: 1px solid var(--ui-divider);
  border-radius: 0 0 var(--ui-radius-lg) var(--ui-radius-lg);
}

.text-model-menu__footer .text-model-menu__manage {
  color: var(--ui-accent);
  font-weight: 600;
}

.text-model-menu__parameters {
  padding: var(--ui-space-2) var(--ui-space-3);
  border-top: 1px solid var(--ui-divider);
}

.text-model-menu__empty {
  padding: var(--ui-space-5) var(--ui-space-3);
  text-align: center;
  color: var(--ui-text-2);
}
</style>
