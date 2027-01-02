import { computed, h, inject, ref } from 'vue'
import { routerKey, type LocationQueryRaw } from 'vue-router'
import { NIcon, type DropdownOption } from 'naive-ui'
import { Bookmark, ExternalLink, FileInput as FileImport } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { getEnvVar } from '@prompt-optimizer/core'
import { openExternalUrl } from '../../utils/open-external-url'
import type { PromptGardenImportRequest } from '../../utils/prompt-garden-import'

export function usePromptGardenMenu() {
  const { t } = useI18n()
  const router = inject(routerKey, null)
  const showPromptGardenImport = ref(false)
  const promptGardenImportIntent = ref<'use' | 'favorite'>('use')

  const isPromptGardenEnabled = computed(() => {
    const value = getEnvVar('VITE_ENABLE_PROMPT_GARDEN_IMPORT').trim().toLowerCase()
    return value === '1' || value === 'true'
  })

  const promptGardenBaseUrl = computed(() =>
    getEnvVar('VITE_PROMPT_GARDEN_BASE_URL').trim().replace(/\/$/, ''),
  )

  const gardenMenuOptions = computed<DropdownOption[]>(() => [
    {
      key: 'discover',
      label: t('common.promptGarden.discover'),
      icon: () => h(NIcon, null, { default: () => h(ExternalLink) }),
    },
    {
      key: 'import-code',
      label: t('common.promptGarden.importPrompt'),
      icon: () => h(NIcon, null, { default: () => h(FileImport) }),
    },
    {
      key: 'import-favorite',
      label: t('common.promptGarden.importFavorite'),
      icon: () => h(NIcon, null, { default: () => h(Bookmark) }),
    },
  ])

  const promptGardenImportDialogTitle = computed(() =>
    promptGardenImportIntent.value === 'favorite'
      ? t('common.promptGarden.importFavoriteTitle')
      : t('common.promptGarden.importTitle'),
  )

  const promptGardenImportDialogHint = computed(() =>
    promptGardenImportIntent.value === 'favorite'
      ? t('common.promptGarden.importFavoriteHint')
      : t('common.promptGarden.importHint'),
  )

  const handleGardenSelect = (key: string) => {
    if (key === 'discover') {
      void openExternalUrl(promptGardenBaseUrl.value, { logPrefix: 'PromptGarden' })
      return
    }
    if (key === 'import-code') {
      promptGardenImportIntent.value = 'use'
      showPromptGardenImport.value = true
      return
    }
    if (key === 'import-favorite') {
      promptGardenImportIntent.value = 'favorite'
      showPromptGardenImport.value = true
    }
  }

  const handleConfirmPromptGardenImport = async (request: PromptGardenImportRequest) => {
    if (!request.importCode || !router) return false

    const currentRoute = router.currentRoute.value
    const query: LocationQueryRaw = {
      ...currentRoute.query,
      importCode: request.importCode,
    }

    if (promptGardenImportIntent.value === 'favorite') {
      query.saveToFavorites = 'confirm'
      delete query.exampleId
    } else {
      delete query.saveToFavorites
      if (request.exampleId) {
        query.exampleId = request.exampleId
      } else {
        delete query.exampleId
      }
    }

    if (request.subModeKey) {
      query.subModeKey = request.subModeKey
    } else {
      delete query.subModeKey
    }

    await router.push({
      path: currentRoute.path,
      query,
    })

    showPromptGardenImport.value = false
    return true
  }

  return {
    isPromptGardenEnabled,
    gardenMenuOptions,
    showPromptGardenImport,
    promptGardenImportDialogTitle,
    promptGardenImportDialogHint,
    handleGardenSelect,
    handleConfirmPromptGardenImport,
  }
}
