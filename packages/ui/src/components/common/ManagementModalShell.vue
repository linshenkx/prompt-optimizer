<template>
  <AdaptiveModal
    v-bind="$attrs"
    :show="show"
    preset="card"
    :title="title"
    :size="size"
    :bordered="bordered"
    :segmented="segmented"
    :auto-focus="resolvedAutoFocus"
    :mask-closable="maskClosable"
    :compact-class="compactClass"
    :style="resolvedStyle"
    :content-style="resolvedContentStyle"
    @update:show="emit('update:show', $event)"
    @after-leave="emit('after-leave')"
  >
    <template v-for="(_, name) in $slots" #[name]="slotProps">
      <slot :name="name" v-bind="slotProps || {}" />
    </template>
  </AdaptiveModal>
</template>

<script setup lang="ts">
import { computed, type CSSProperties } from 'vue'
import type { CardProps } from 'naive-ui'
import AdaptiveModal from './AdaptiveModal.vue'
import { useWorkspaceLayout } from '../../composables/ui/useWorkspaceLayout'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    show?: boolean
    title?: string
    compactClass?: string
    width?: string
    maxWidth?: string
    desktopHeight?: string
    compactStyle?: CSSProperties
    compactContentStyle?: string | CSSProperties
    bodyPadding?: 'default' | 'none'
    scrollable?: 'internal' | 'body'
    size?: CardProps['size']
    bordered?: boolean
    segmented?: CardProps['segmented']
    autoFocus?: boolean
    maskClosable?: boolean
  }>(),
  {
    show: false,
    title: '',
    width: '90vw',
    maxWidth: '1200px',
    desktopHeight: 'min(82vh, 820px)',
    bodyPadding: 'default',
    scrollable: 'internal',
    size: 'large',
    bordered: false,
    segmented: true,
    maskClosable: true,
  },
)

const emit = defineEmits<{
  'update:show': [value: boolean]
  'after-leave': []
}>()

const { isCompact } = useWorkspaceLayout()

const resolvedAutoFocus = computed(() =>
  props.autoFocus !== undefined ? props.autoFocus : !isCompact.value,
)

const resolvedStyle = computed<CSSProperties>(() => {
  if (isCompact.value) {
    return props.compactStyle ?? { width: props.width, maxWidth: props.maxWidth }
  }
  return {
    width: props.width,
    maxWidth: props.maxWidth,
    height: props.desktopHeight,
    maxHeight: '90vh',
  }
})

const resolvedContentStyle = computed<string | CSSProperties | undefined>(() => {
  if (isCompact.value) {
    return props.compactContentStyle
  }
  return {
    ...(props.bodyPadding === 'none' ? { padding: '0' } : {}),
    display: 'flex',
    flexDirection: 'column',
    flex: '1 1 auto',
    minHeight: '0',
    overflow: props.scrollable === 'body' ? 'auto' : 'hidden',
  }
})
</script>
