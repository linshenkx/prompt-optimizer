<template>
  <ToastUI>
    <NLayout ref="layoutRoot" class="compact-viewport-frame" :style="{ height: isCompact ? '100dvh' : '100vh', maxHeight: isCompact ? '100dvh' : '100vh' }" style="position: fixed; inset: 0; width: 100vw;
    overflow: hidden; display: flex; min-height: 0;"
    content-style="height: 100%; max-height: 100%; min-height: 0; overflow: hidden;"
    >

      <NFlex vertical class="compact-viewport-frame" :style="{ height: isCompact ? '100dvh' : '100vh', maxHeight: isCompact ? '100dvh' : '100vh' }" style="position: fixed; inset: 0; width: 100vw; min-height: 0;">
      <NLayoutHeader v-show="isCompact" class="compact-header"><slot name="mobile-nav" /></NLayoutHeader>
      <NLayoutHeader v-show="!isCompact" class="theme-header nav-header-enhanced">
        <NFlex justify="space-between" align="center" class="w-full nav-content" :lang="locale" :wrap="false" :size="8">
          <NFlex align="center" :size="0" :wrap="false" class="nav-primary">
            <NButton
              text
              class="brand-link"
              :aria-label="t('common.appName')"
              :title="t('common.appName')"
              @click="openBrandWebsite"
            >
              <NFlex align="center" :size="8" :wrap="false">
                <AppPreviewImage
                  :src="logoSrc"
                  alt="Logo"
                  :width="logoSize"
                  :height="logoSize"
                  object-fit="cover"
                  class="logo-image"
                  :show-toolbar="false"
                  :preview-disabled="true"
                  :fallback-src="fallbackLogoSrc"
                />
                <NText class="theme-title" tag="h2">
                  <slot name="title">{{ t('common.appName') }}</slot>
                </NText>
              </NFlex>
            </NButton>

            <div class="core-navigation">
              <slot name="core-nav"></slot>
            </div>
          </NFlex>

          <NFlex align="center" :size="8" :wrap="false" justify="end" class="nav-actions" :lang="locale">
            <slot name="actions"></slot>
          </NFlex>
        </NFlex>
      </NLayoutHeader>

      <NLayoutContent has-sider
        style="flex: 1; min-height: 0; overflow: hidden;"
        :content-style="isCompact ? 'height: 100%; min-height: 0; padding: 0; display: flex; flex-direction: column; overflow: hidden;' : 'height: 100%; max-height: 100%; min-height: 0; box-sizing: border-box; padding: 16px clamp(16px, 2vw, 32px) 20px; display: flex; flex-direction: column; align-items: stretch; overflow: hidden;'"
      >
        <div ref="contentRoot" class="main-content-wrapper">
          <slot name="main"></slot>
        </div>
      </NLayoutContent>
      </NFlex>

      <slot name="modals"></slot>

    </NLayout>
  </ToastUI>
</template>

<script setup lang="ts">
import { useWorkspaceLayout } from '../composables/ui/useWorkspaceLayout'
const { isCompact, containerWidth, contentHeight } = useWorkspaceLayout()
const layoutRoot = ref()
const contentRoot = ref<HTMLElement>()
useResizeObserver(contentRoot, (entries) => {
  const height = entries[0]?.contentRect.height
  if (height) contentHeight.value = height
})
useResizeObserver(layoutRoot, (entries) => {
  const width = entries[0]?.contentRect.width
  if (width) containerWidth.value = width
})

import { computed, ref, onMounted, onUnmounted } from 'vue'
import { useResizeObserver } from '@vueuse/core'

import { useI18n } from 'vue-i18n'
import { NButton, NLayout, NLayoutHeader, NLayoutContent, NFlex, NText } from 'naive-ui'
import ToastUI from './Toast.vue'
import logoImage from '../assets/logo.png'
import AppPreviewImage from './media/AppPreviewImage.vue'
import { openExternalUrl } from '../utils/open-external-url'
import { i18n } from '../plugins/i18n'

const { t } = useI18n()
const locale = computed(() => i18n.global.locale.value)

const logoSrc = logoImage

const createFallbackSvg = () => {
  const svg = `data:image/svg+xml,${encodeURIComponent(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none">
      <rect width="32" height="32" rx="6" fill="#3b82f6"/>
      <text x="16" y="21" text-anchor="middle" fill="white" font-family="system-ui" font-size="14" font-weight="bold">P</text>
    </svg>
  `)}`
  return svg
}

const fallbackLogoSrc = createFallbackSvg()

const windowWidth = ref(typeof window !== 'undefined' ? window.innerWidth : 1024)

const updateWindowWidth = () => {
  windowWidth.value = window.innerWidth
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    windowWidth.value = window.innerWidth
    window.addEventListener('resize', updateWindowWidth)
  }
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener('resize', updateWindowWidth)
  }
})

const logoSize = computed(() => {
  if (windowWidth.value < 480) {
    return 20
  } else if (windowWidth.value < 640) {
    return 24
  }
  return 28
})

const openBrandWebsite = async () => {
  await openExternalUrl('https://always200.com', { logPrefix: 'MainLayout' })
}
</script>

<style>
.main-content-wrapper {
  width: 100%;
  margin: 0;
  height: 100%;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.main-content-wrapper > * {
  flex: 1;
  min-height: 0;
}

.theme-header.nav-header-enhanced {
  display: flex;
  align-items: center;
  flex-shrink: 0;
  min-height: var(--ui-header-height);
  padding: var(--ui-space-2) var(--ui-space-5);
  background: var(--ui-surface);
  border-bottom: 1px solid var(--ui-border);
}

.nav-actions {
  min-width: 0;
  flex: 1;
  container: header-actions / inline-size;
}

.nav-primary {
  min-width: 0;
  max-width: calc(100% - 410px);
}

.nav-primary .core-navigation,
.nav-primary .core-navigation > * {
  min-width: 0;
}

.nav-actions > * {
  flex-shrink: 0;
}

/* Measure the space left after the brand and mode selectors, not the viewport. */
.nav-header-enhanced .nav-actions .action-button {
  width: var(--nav-action-width, auto);
  padding-inline: 5px;
}

.nav-header-enhanced .nav-actions .action-button-label {
  display: var(--nav-label-display, inline);
}

.nav-header-enhanced .nav-actions .action-button .n-button__icon {
  margin-right: var(--nav-icon-margin, 5px);
}

@container header-actions (max-width: 1000px) {
  .nav-header-enhanced .nav-actions .theme-toggle {
    width: 28px;
    padding: 0;
  }
  .nav-header-enhanced .nav-actions .theme-toggle-label {
    display: none;
  }
  .nav-header-enhanced .nav-actions .theme-toggle .n-button__icon {
    margin-right: 0;
  }
}

/* Configuration labels yield before the frequent favorites/templates/history. */
@container header-actions (max-width: 1000px) {
  .nav-header-enhanced .nav-actions:lang(en) .nav-config-action {
    --nav-label-display: none;
    --nav-icon-margin: 0px;
    --nav-action-width: 36px;
  }
}

@container header-actions (max-width: 640px) {
  .nav-header-enhanced .nav-actions .nav-config-action {
    --nav-label-display: none;
    --nav-icon-margin: 0px;
    --nav-action-width: 34px;
  }
}

@container header-actions (max-width: 680px) {
  .nav-header-enhanced .nav-actions:lang(en) .modal-action-group {
    --nav-label-display: none;
    --nav-icon-margin: 0px;
    --nav-action-width: 36px;
  }
}

@container header-actions (max-width: 555px) {
  .nav-header-enhanced .nav-actions .modal-action-group {
    --nav-label-display: none;
    --nav-icon-margin: 0px;
    --nav-action-width: 36px;
  }
}

@container header-actions (max-width: 500px) {
  .nav-header-enhanced .nav-actions .page-destination-group {
    --nav-label-display: none;
    --nav-icon-margin: 0px;
    --nav-action-width: 36px;
  }
}

/* Long English mode names need the brand's text space at the desktop minimum.
   The logo keeps its name/tooltip; compact spacing keeps the header single-row at 1024px. */
@media (max-width: 1280px) {
  .nav-content:lang(en) .theme-title {
    display: none;
  }
}

@media (max-width: 1180px) {
  .theme-header.nav-header-enhanced {
    padding: var(--ui-space-2) var(--ui-space-3);
  }

  .nav-primary {
    max-width: calc(100% - 304px);
  }

  .core-navigation {
    margin-left: var(--ui-space-2);
    padding-left: var(--ui-space-2);
  }

  .nav-header-enhanced .nav-actions,
  .nav-header-enhanced .nav-actions .n-flex {
    gap: 2px !important;
  }

  .nav-header-enhanced .nav-actions .n-divider--vertical {
    margin: 0 2px;
  }

  .nav-header-enhanced .nav-actions:lang(en) .nav-config-action,
  .nav-header-enhanced .nav-actions:lang(en) .modal-action-group,
  .nav-header-enhanced .nav-actions:lang(en) .page-destination-group {
    --nav-action-width: 28px;
  }
}

.nav-header-enhanced .brand-link {
  align-items: center;
  padding: var(--ui-space-1) var(--ui-space-2);
  border-radius: var(--ui-radius-md);
  color: inherit;
  transition:
    background-color var(--ui-duration-fast) var(--ui-ease),
    box-shadow var(--ui-duration-fast) var(--ui-ease);
}

.nav-header-enhanced .brand-link.n-button:hover,
.nav-header-enhanced .brand-link.n-button:focus-visible {
  background-color: var(--ui-surface-muted);
}

.brand-link:focus-visible {
  box-shadow: var(--ui-focus-ring);
}

.logo-image {
  border-radius: var(--ui-radius-sm);
  flex-shrink: 0;
}

.theme-title {
  margin: 0;
  font-size: var(--ui-text-md);
  font-weight: 650;
  line-height: 1.2;
  letter-spacing: -0.015em;
  white-space: nowrap;
}

.core-navigation {
  display: flex;
  align-items: center;
  margin-left: var(--ui-space-3);
  padding-left: var(--ui-space-3);
  border-left: 1px solid var(--ui-border);
  min-height: 28px;
}

@media (max-width: 639px) {
  .logo-image {
    border-radius: var(--ui-radius-xs);
  }

  .core-navigation {
    margin-left: var(--ui-space-2);
    padding-left: var(--ui-space-2);
  }
}

/* Desktop Electron integrated titlebar (titleBarStyle: 'hidden' + titleBarOverlay / traffic lights) */
html[data-desktop-titlebar="integrated"] .theme-header.nav-header-enhanced {
  box-sizing: border-box;
  -webkit-app-region: drag;
  user-select: none;
}

html[data-desktop-titlebar="integrated"] .theme-header.nav-header-enhanced :where(
  .brand-link,
  .core-navigation,
  .nav-actions > *,
  button,
  a,
  input,
  select,
  textarea,
  [role="button"],
  [role="tab"],
  [role="menuitem"],
  .n-button,
  .n-badge
) {
  -webkit-app-region: no-drag;
}

html[data-desktop-titlebar="integrated"]:not([data-desktop-platform="darwin"]):not([data-desktop-fullscreen="true"]) .theme-header.nav-header-enhanced {
  padding-right: max(148px, calc(100vw - env(titlebar-area-x, 0px) - env(titlebar-area-width, calc(100vw - 138px)) + 10px));
}

html[data-desktop-titlebar="integrated"][data-desktop-platform="darwin"]:not([data-desktop-fullscreen="true"]) .theme-header.nav-header-enhanced {
  padding-left: max(84px, env(titlebar-area-x, 84px));
}

@media (max-width: 1420px) {
  html[data-desktop-titlebar="integrated"] .nav-content:lang(en) .theme-title {
    display: none;
  }
}

@media (max-width: 1360px) {
  html[data-desktop-titlebar="integrated"] .theme-header.nav-header-enhanced {
    padding-top: var(--ui-space-2);
    padding-bottom: var(--ui-space-2);
    padding-left: var(--ui-space-3);
  }

  html[data-desktop-titlebar="integrated"][data-desktop-platform="darwin"]:not([data-desktop-fullscreen="true"]) .theme-header.nav-header-enhanced {
    padding-left: max(84px, env(titlebar-area-x, 84px));
  }

  html[data-desktop-titlebar="integrated"] .nav-primary {
    max-width: calc(100% - 356px);
  }

  html[data-desktop-titlebar="integrated"] .core-navigation {
    margin-left: var(--ui-space-2);
    padding-left: var(--ui-space-2);
  }

  html[data-desktop-titlebar="integrated"] .app-core-nav {
    gap: 4px;
  }

  html[data-desktop-titlebar="integrated"] .app-core-nav .nav-mode-selector .n-radio-button {
    padding-inline: 5px;
    font-size: 12px;
  }

  html[data-desktop-titlebar="integrated"] .nav-header-enhanced .nav-actions,
  html[data-desktop-titlebar="integrated"] .nav-header-enhanced .nav-actions .n-flex {
    gap: 4px !important;
  }

  html[data-desktop-titlebar="integrated"] .nav-header-enhanced .nav-actions .aux-icon-group,
  html[data-desktop-titlebar="integrated"] .nav-header-enhanced .nav-actions .page-destination-group,
  html[data-desktop-titlebar="integrated"] .nav-header-enhanced .nav-actions .modal-action-group {
    gap: 2px;
  }

  html[data-desktop-titlebar="integrated"] .nav-header-enhanced .nav-actions .page-destination-group {
    padding-right: 4px;
  }

  html[data-desktop-titlebar="integrated"] .nav-header-enhanced .nav-actions .n-divider--vertical {
    margin: 0 2px;
  }

  html[data-desktop-titlebar="integrated"] .nav-header-enhanced .nav-actions .nav-config-action,
  html[data-desktop-titlebar="integrated"] .nav-header-enhanced .nav-actions .modal-action-group,
  html[data-desktop-titlebar="integrated"] .nav-header-enhanced .nav-actions .page-destination-group {
    --nav-label-display: none;
    --nav-icon-margin: 0px;
    --nav-action-width: 28px;
  }
}

@media (max-width: 1120px) {
  html[data-desktop-titlebar="integrated"]:not([data-desktop-fullscreen="true"]) .theme-title {
    display: none;
  }
}
</style>
