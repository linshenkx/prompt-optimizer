<template>
  <NSelect
    ref="selectRef"
    :theme-overrides="selectTheme"
    v-bind="forwardedAttrs"
    :value="normalizedValue"
    :options="mappedOptions"
    :render-label="renderOptionLabel"
    :render-tag="multiple ? renderSelectedTag : undefined"
    @update:value="onUpdateValue"
    @update:show="onUpdateShow"
  >
    <template #empty>
      <slot name="empty">
        <NSpace vertical align="center" class="swc-empty">
          <NText class="swc-empty__label" depth="3">{{ emptyText || t('model.select.noAvailableModels') }}</NText>
          <NButton
            v-if="shouldShowEmptyConfigCTA"
            data-testid="select-empty-config-action"
            type="tertiary"
            size="small"
            ghost
            @click="emitConfig()"
          >
            <template #icon>
              <Settings2 />
            </template>
            {{ configText || t('model.select.configure') }}
          </NButton>
        </NSpace>
      </slot>
    </template>

    <template #action>
      <slot name="action">
        <div v-if="shouldShowConfigAction" class="swc-footer">
          <NButton class="swc-footer__action" quaternary size="small" @click="emitConfig()">
            <template #icon>
              <Settings2 />
            </template>
            {{ configText || t('model.select.configure') }}
          </NButton>
        </div>
      </slot>
    </template>
  </NSelect>
</template>

<script setup lang="ts">
import { Settings2 } from '@lucide/vue'
import { computed, h, ref, useAttrs, useId, toValue, type ComputedRef, type Ref, type StyleValue } from 'vue'

import { useI18n } from 'vue-i18n'
import { NSelect, NSpace, NButton, NText, type SelectOption as NaiveSelectOption, type SelectFilter } from 'naive-ui'

import type { SelectOption as StandardSelectOption } from '../types/select-options'
import { useWorkspaceLayout } from '../composables/ui/useWorkspaceLayout'
import { useSelectMenuViewport } from '../composables/ui/useSelectMenuViewport'

type SelectOption = StandardSelectOption<unknown>

type OptionsSource = SelectOption[] | Ref<SelectOption[]> | ComputedRef<SelectOption[]>

// All attributes are forwarded below, after merging viewport/menu settings.
defineOptions({ inheritAttrs: false })

interface Props {
  // Allow null so callers can intentionally clear selection.
  modelValue: string | number | Array<string | number> | null
  options: OptionsSource
  getPrimary: (opt: SelectOption) => string
  getSecondary?: (opt: SelectOption) => string
  getValue: (opt: SelectOption) => string | number
  selectedTooltip?: boolean
  showConfigAction?: boolean
  showEmptyConfigCTA?: boolean
  configText?: string
  emptyText?: string
  multiple?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: null,
  options: () => [],
  getSecondary: undefined,
  selectedTooltip: true,
  showConfigAction: false,
  showEmptyConfigCTA: false,
  configText: undefined,
  emptyText: undefined,
  multiple: false
})

const emit = defineEmits<{
  'update:modelValue': [value: string | number | Array<string | number> | null]
  'update:show': [show: boolean]
  'config': [payload?: Record<string, unknown>]
}>()

const selectTheme = {
  peers: {
    InternalSelection: {
      borderRadius: 'var(--ui-radius-md)',
      color: 'var(--ui-surface)',
      colorActive: 'var(--ui-surface)',
      textColor: 'var(--ui-text-1)',
      placeholderColor: 'var(--ui-text-3)',
      border: '1px solid var(--ui-border)',
      borderHover: '1px solid var(--ui-border-strong)',
      borderFocus: '1px solid var(--ui-accent)',
      borderActive: '1px solid var(--ui-accent)',
    },
    InternalSelectMenu: {
      borderRadius: 'var(--ui-radius-lg)',
      color: 'var(--ui-surface)',
      actionDividerColor: 'var(--ui-divider)',
      optionTextColor: 'var(--ui-text-1)',
      optionColorPending: 'var(--ui-surface-hover)',
      optionTextColorActive: 'var(--ui-accent)',
      optionCheckColor: 'var(--ui-accent)',
      optionColorActive: 'var(--ui-accent-soft)',
      optionColorActivePending: 'var(--ui-accent-soft)',
    },
  },
}

const attrs = useAttrs() as Record<string, unknown>
const { t } = useI18n()
const { isCompact } = useWorkspaceLayout()
const selectRef = ref<{ $el: HTMLElement } | null>(null)
const menuVisible = ref(false)
const generatedMenuId = `swc-menu-${useId()}`
const menuId = computed(() => {
  const menuProps = (attrs['menu-props'] || attrs.menuProps || {}) as Record<string, unknown>
  return typeof menuProps.id === 'string' ? menuProps.id : generatedMenuId
})
const menuViewport = useSelectMenuViewport({
  show: menuVisible,
  isCompact,
  getTrigger: () => selectRef.value?.$el ?? null,
  getMenu: () => document.getElementById(menuId.value),
  getPlacement: () => typeof attrs.placement === 'string' ? attrs.placement : 'bottom-start',
})
const onUpdateShow = (show: boolean) => {
  menuVisible.value = show
  emit('update:show', show)
}

// 检测是否有 config 事件处理器 - 始终显示配置按钮确保功能可用
// 动态显示配置相关功能（由父级显式开启）
const shouldShowConfigAction = computed(() => !!props.showConfigAction)
const shouldShowEmptyConfigCTA = computed(() => !!props.showEmptyConfigCTA)

// 将外部原始 options 转换为 NSelect 可识别的选项，label 为两行结构
const mappedOptions = computed(() => {
  // 使用 toValue 解包可能的 Ref，兼容直接传递 ref 或数组
  const optionsArray = toValue(props.options) || []
  return optionsArray.map((opt: SelectOption) => {
    const primary = props.getPrimary(opt) || ''
    const secondary = props.getSecondary ? (props.getSecondary(opt) || '') : ''
    const value = props.getValue(opt)
    return {
      label: primary,
      value,
      raw: opt,
      primary,
      secondary
    }
  })
})

// 使用 Naive UI 官方的 render-label 自定义选项渲染
const renderOptionLabel = (option: { primary: string; secondary: string; raw: SelectOption }) => {
  const primary = option?.primary || ''
  const secondary = option?.secondary || ''
  const title = props.selectedTooltip && secondary ? `${primary} · ${secondary}` : undefined
  return h('div', { class: 'swc-opt', title }, [
    h('div', { class: 'swc-primary' }, primary),
    secondary ? h('div', { class: 'swc-secondary' }, secondary) : null
  ])
}

// 多选 tag 渲染
const renderSelectedTag = ({
  option
}: {
  option: NaiveSelectOption & { primary?: string; secondary?: string }
  handleClose: () => void
}) => {
  const title = props.selectedTooltip && option?.secondary ? `${option.primary} · ${option.secondary}` : undefined
  return h('span', { title }, option?.primary || '')
}

// 透传属性，若无自定义 filter，则提供默认过滤（匹配主/副文本）
const forwardedAttrs = computed(() => {
  const hasCustomFilter = Object.prototype.hasOwnProperty.call(attrs, 'filter')
  const internalFilter = (pattern: string, option: { primary: string; secondary: string }) => {
    const p = (pattern || '').toLowerCase()
    return (
      (option?.primary || '').toLowerCase().includes(p) ||
      (option?.secondary || '').toLowerCase().includes(p)
    )
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { ['onUpdate:value']: _, multiple: attrsMultiple, class: rootClass, ['menu-props']: menuPropsKebab, menuProps, style: rootStyle, ...rest } = attrs as Record<string, unknown>

  const normalizedMultiple =
    typeof attrsMultiple === 'boolean'
      ? attrsMultiple
      : attrsMultiple != null
        ? true
        : props.multiple

  // 规范：通过 class & menu-props.class 注入样式作用域，避免使用 :deep
  const mergedRootClass = [rootClass, 'swc-select'].filter(Boolean).join(' ')
  const mp = (menuPropsKebab || menuProps || {}) as Record<string, unknown>
  const mergedMenuClass = [mp.class, 'swc-select-menu', menuViewport.layout.value && 'swc-select-menu--viewport'].filter(Boolean).join(' ')
  const normalizedMenuProps = {
    ...mp,
    id: menuId.value,
    class: mergedMenuClass,
    ...(menuViewport.menuStyle.value ? { style: [mp.style as StyleValue, menuViewport.menuStyle.value] } : {}),
  }

  const customFilter = (attrs as Record<string, unknown>).filter
  const resolvedFilter: SelectFilter = hasCustomFilter && typeof customFilter === 'function'
    ? (customFilter as SelectFilter)
    : (internalFilter as unknown as SelectFilter)
 
  return {
    filterable: true,
    multiple: normalizedMultiple,
    class: mergedRootClass,
    style: rootStyle as StyleValue,
    menuProps: normalizedMenuProps,
    ...rest,
    ...(menuViewport.layout.value ? { placement: menuViewport.layout.value.placement } : {}),
    filter: resolvedFilter
  }
})

const normalizedValue = computed(() => props.modelValue)

const onUpdateValue = (val: string | number | Array<string | number> | null) => {
  emit('update:modelValue', val)
  const cb = (attrs as Record<string, unknown>)['onUpdate:value']
  if (typeof cb === 'function') cb(val)
}

const emitConfig = () => emit('config')
</script>

<style scoped>
.swc-empty {
  padding-block: var(--ui-space-3);
}
.swc-empty__label {
  color: var(--ui-text-2);
  font-size: var(--ui-text-sm);
}
.swc-footer {
  display: flex;
  justify-content: flex-end;
}
.swc-footer__action {
  border-radius: var(--ui-radius-sm);
  color: var(--ui-accent);
  font-weight: 600;
}
</style>

<style>
.swc-select {
  min-width: 160px;
}
.swc-select-menu > .n-base-select-menu__action {
  padding: var(--ui-space-2) var(--ui-space-3);
  border-radius: 0 0 var(--ui-radius-lg) var(--ui-radius-lg);
  background: var(--ui-surface-subtle);
}
/* Only open compact selectors receive this class. Keep search and menu scrolling native. */
.swc-select-menu--viewport {
  display: flex;
  flex-direction: column;
}
.swc-select-menu--viewport > .n-scrollbar {
  min-height: 0;
  flex-shrink: 1;
}
.swc-select-menu--viewport > [data-action],
.swc-select-menu--viewport > [data-header] {
  flex-shrink: 0;
}
.swc-select-menu--viewport > [data-empty] {
  box-sizing: border-box;
  min-height: 0;
  max-height: var(--swc-menu-body-height);
  overflow-y: auto;
}
.swc-select-menu .n-base-select-option__content {
  display: block;
  white-space: normal;
}
.swc-select-menu .n-base-select-option {
  padding-block: var(--ui-space-1);
}
.swc-select-menu .n-base-select-option::before {
  border-radius: var(--ui-radius-sm);
}
.swc-select-menu .swc-primary,
.swc-select .swc-primary {
  font-weight: 500;
  line-height: 1.35;
}
.swc-select-menu .swc-secondary {
  color: var(--ui-text-2);
  font-size: var(--ui-text-xs);
  line-height: 1.35;
  overflow-wrap: anywhere;
}
.swc-select .n-base-selection .swc-secondary,
.swc-select .n-base-selection-label .swc-secondary {
  display: none;
}
</style>
