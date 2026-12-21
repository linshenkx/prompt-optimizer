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
import { computed, h } from 'vue'

import { useI18n } from 'vue-i18n'
import { NButton, NDropdown, type DropdownOption } from 'naive-ui'
import { useNaiveTheme } from '../composables/ui/useNaiveTheme'

const { t } = useI18n()

const { themeId, availableThemes, changeTheme } = useNaiveTheme()

// Two-tone swatches mirror each theme's surface polarity and primary accent.
const themeSwatches = {
  light: { surface: '#f5f6f9', accent: '#545bb8', border: '#c5cbd8' },
  dark: { surface: '#12151e', accent: '#7c86f5', border: '#3c455d' },
  blue: { surface: '#eff4fb', accent: '#2e5fc2', border: '#b8cae6' },
  classic: { surface: '#f4eee3', accent: '#9b5332', border: '#d2c3ad' },
  green: { surface: '#0e1d18', accent: '#22a67d', border: '#274d40' },
  purple: { surface: '#141024', accent: '#8e71e8', border: '#3e3361' },
} as const

const createThemeSwatch = (id: string) => {
  const swatch = themeSwatches[id as keyof typeof themeSwatches]
  if (!swatch) return null
  return h('span', {
    'aria-hidden': 'true',
    class: 'theme-swatch-dot',
    style: {
      display: 'inline-block',
      width: '14px',
      height: '14px',
      borderRadius: '999px',
      flexShrink: '0',
      boxSizing: 'border-box',
      border: `1px solid ${swatch.border}`,
      background: `linear-gradient(135deg, ${swatch.surface} 0% 52%, ${swatch.accent} 52% 100%)`,
    },
  })
}

const currentThemeIcon = computed(() => createThemeSwatch(themeId.value))

const currentThemeLabel = computed(() => {
  return t(`theme.${themeId.value}`)
})

const dropdownOptions = computed<DropdownOption[]>(() => {
  return availableThemes.map(theme => ({
    key: theme.id,
    label: t(`theme.${theme.id}`),
    icon: () => createThemeSwatch(theme.id)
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
