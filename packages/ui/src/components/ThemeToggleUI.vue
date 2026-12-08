<template>
  <NDropdown
    :options="dropdownOptions"
    @select="handleThemeSelect"
    placement="bottom-end"
    trigger="click"
  >
    <NButton
      quaternary
      size="small"
      class="theme-toggle"
      :aria-label="currentThemeLabel"
      :title="currentThemeLabel"
    >
      <template #icon>
        <component :is="currentThemeIcon" />
      </template>
      <span class="theme-toggle-label max-md:hidden truncate">{{ currentThemeLabel }}</span>
    </NButton>
  </NDropdown>
</template>

<script setup lang="ts">
import { Sun, Moon, Snowflake, Palette, Leaf, Bot } from '@lucide/vue'
import { computed, h } from 'vue'

import { useI18n } from 'vue-i18n'
import { NButton, NDropdown, type DropdownOption } from 'naive-ui'
import { useNaiveTheme } from '../composables/ui/useNaiveTheme'

const { t } = useI18n()

const { themeId, availableThemes, changeTheme } = useNaiveTheme()

// Theme choices share Lucide geometry and retain their identifying colors.
const themeIcons = {
  light: { icon: Sun, color: '#a16207' },
  dark: { icon: Moon, color: '#60a5fa' },
  blue: { icon: Snowflake, color: '#2563eb' },
  classic: { icon: Palette, color: '#8c5a32' },
  green: { icon: Leaf, color: '#16a34a' },
  purple: { icon: Bot, color: '#a855f7' },
}
const createThemeIcon = (id: string, isColored = false) => {
  const theme = themeIcons[id as keyof typeof themeIcons]
  if (!theme) return null
  return h(theme.icon, { size: 16, color: isColored ? theme.color : 'currentColor', 'aria-hidden': true })
}

const currentThemeIcon = computed(() => createThemeIcon(themeId.value, true))

const currentThemeLabel = computed(() => {
  return t(`theme.${themeId.value}`)
})

const dropdownOptions = computed<DropdownOption[]>(() => {
  return availableThemes.map(theme => ({
    key: theme.id,
    label: t(`theme.${theme.id}`),
    icon: () => createThemeIcon(theme.id, true)
  }))
})

const handleThemeSelect = (key: string) => {
  changeTheme(key)
}
</script>

<style scoped>
.theme-toggle {
  padding-inline: var(--ui-space-2);
  border-radius: var(--ui-radius-sm);
}

.theme-toggle-label {
  font-size: var(--ui-text-sm);
}
</style>
