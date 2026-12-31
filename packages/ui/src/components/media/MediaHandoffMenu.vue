<template>
  <NDropdown
    trigger="click"
    placement="bottom-end"
    :options="menuOptions"
    :disabled="disabled || handingOff"
    @select="handleSelect"
  >
    <NButton
      :size="size"
      :secondary="!quaternary"
      :quaternary="quaternary"
      :disabled="disabled"
      :loading="handingOff"
      :aria-label="t('mediaHandoff.sendTo')"
      :title="t('mediaHandoff.sendTo')"
      :data-testid="testId"
    >
      <template #icon>
        <NIcon :size="size === 'tiny' ? 13 : 14">
          <Send />
        </NIcon>
      </template>
      <template v-if="!iconOnly">{{ t('mediaHandoff.sendTo') }}</template>
    </NButton>
  </NDropdown>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NButton, NDropdown, NIcon, type DropdownOption } from 'naive-ui'
import { Send } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import {
  useMediaHandoff,
  type MediaHandoffSource,
  type MediaHandoffTarget,
} from '../../composables/media/useMediaHandoff'

const props = withDefaults(defineProps<{
  source: MediaHandoffSource | null | undefined
  disabled?: boolean
  size?: 'tiny' | 'small'
  iconOnly?: boolean
  quaternary?: boolean
  testId?: string
}>(), {
  disabled: false,
  size: 'small',
  iconOnly: false,
  quaternary: false,
  testId: undefined,
})

const { t } = useI18n()
const { handingOff, sendTo, isVideoDisabled } = useMediaHandoff()

const videoDisabled = computed(() => isVideoDisabled())

const menuOptions = computed<DropdownOption[]>(() => [
  { key: 'i2i', label: t('mediaHandoff.sendToI2I') },
  { key: 'multiimage', label: t('mediaHandoff.sendToMultiImage') },
  {
    key: 'video-group',
    label: videoDisabled.value
      ? `${t('mediaHandoff.sendToVideoGroup')} (${t('video.extension')})`
      : t('mediaHandoff.sendToVideoGroup'),
    disabled: videoDisabled.value,
    children: videoDisabled.value ? undefined : [
      { key: 'video-first', label: t('mediaHandoff.sendToVideoFirstFrame') },
      { key: 'video-last', label: t('mediaHandoff.sendToVideoLastFrame') },
      { key: 'video-reference', label: t('mediaHandoff.sendToVideoReference') },
    ],
  },
  { key: 'arena', label: t('mediaHandoff.sendToArena') },
])

const handleSelect = (key: string | number) => {
  if (!props.source || props.disabled || handingOff.value) return
  if (
    key !== 'i2i' &&
    key !== 'multiimage' &&
    key !== 'video-first' &&
    key !== 'video-last' &&
    key !== 'video-reference' &&
    key !== 'arena'
  ) {
    return
  }
  void sendTo(key as MediaHandoffTarget, props.source)
}
</script>
