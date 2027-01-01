<template>
  <NAlert :type="alertType" :show-icon="true" class="chrome-builtin-panel" data-testid="chrome-builtin-panel">
    <div class="chrome-builtin-body">
      <div class="chrome-builtin-title">{{ statusTitle }}</div>
      <div class="chrome-builtin-desc">{{ statusDescription }}</div>
      <a
        href="https://developer.chrome.com/docs/ai/prompt-api"
        target="_blank"
        rel="noopener noreferrer"
        class="chrome-builtin-doc-link"
      >
        {{ t('modelManager.localProviderHelp.docs') }}
      </a>
      <NProgress
        v-if="downloadPercent !== null"
        type="line"
        :percentage="downloadPercent"
        :show-indicator="true"
      />
      <div class="chrome-builtin-actions">
        <NButton
          v-if="showDownloadButton"
          size="tiny"
          secondary
          type="primary"
          :loading="preparing"
          @click="handleDownload"
        >
          {{ t('modelManager.chromeBuiltIn.downloadAction') }}
        </NButton>
        <NButton
          size="tiny"
          quaternary
          :loading="checking"
          @click="refreshStatus"
        >
          {{ t('modelManager.chromeBuiltIn.recheckAction') }}
        </NButton>
      </div>
    </div>
  </NAlert>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NProgress } from 'naive-ui'
import {
  checkChromeBuiltInAvailability,
  prepareChromeBuiltInModel,
  type ChromeBuiltInAvailability,
  type ChromeBuiltInDownloadProgress,
  type ChromeBuiltInStatus,
} from '@prompt-optimizer/core'

const emit = defineEmits<{
  (e: 'availability', availability: ChromeBuiltInAvailability): void
}>()

const { t } = useI18n()
const status = ref<ChromeBuiltInStatus | null>(null)
const checking = ref(false)
const preparing = ref(false)
const progress = ref<ChromeBuiltInDownloadProgress | null>(null)

const availability = computed<ChromeBuiltInAvailability>(() => status.value?.availability ?? 'unavailable')

const alertType = computed<'success' | 'info' | 'warning' | 'error'>(() => {
  if (availability.value === 'available') return 'success'
  if (availability.value === 'downloadable' || availability.value === 'downloading') return 'info'
  if (availability.value === 'api-missing') return 'warning'
  return 'error'
})

const statusTitle = computed(() => t(`modelManager.chromeBuiltIn.title.${availability.value}`))
const statusDescription = computed(() => {
  if (status.value?.error) {
    return t('modelManager.chromeBuiltIn.statusWithError', {
      status: t(`modelManager.chromeBuiltIn.status.${availability.value}`),
      error: status.value.error,
    })
  }
  return t(`modelManager.chromeBuiltIn.status.${availability.value}`)
})

const downloadPercent = computed(() => {
  if (!progress.value) return null
  const loaded = Number(progress.value.loaded)
  if (!Number.isFinite(loaded)) return null
  const pct = loaded <= 1 ? loaded * 100 : loaded
  return Math.max(0, Math.min(100, Math.round(pct)))
})

const showDownloadButton = computed(
  () => availability.value === 'downloadable' || availability.value === 'downloading',
)

async function refreshStatus() {
  checking.value = true
  try {
    status.value = await checkChromeBuiltInAvailability()
    emit('availability', status.value.availability)
  } finally {
    checking.value = false
  }
}

async function handleDownload() {
  preparing.value = true
  progress.value = { loaded: 0 }
  try {
    status.value = await prepareChromeBuiltInModel((p) => {
      progress.value = p
    })
    emit('availability', status.value.availability)
  } finally {
    preparing.value = false
  }
}

onMounted(() => {
  void refreshStatus()
})
</script>

<style scoped>
.chrome-builtin-body {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.chrome-builtin-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-text-1);
}
.chrome-builtin-desc {
  font-size: 12px;
  color: var(--ui-text-2);
}
.chrome-builtin-doc-link {
  font-size: 12px;
  color: var(--ui-accent);
  text-decoration: underline;
  width: fit-content;
}
.chrome-builtin-actions {
  display: flex;
  gap: 8px;
  margin-top: 2px;
}
</style>
