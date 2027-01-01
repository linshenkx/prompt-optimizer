<template>
  <div class="chrome-builtin-panel" data-testid="chrome-builtin-panel">
    <div class="chrome-builtin-head">
      <div class="chrome-builtin-title-row">
        <span class="chrome-status-dot" :class="`chrome-status-dot--${statusTone}`" aria-hidden="true" />
        <span class="chrome-builtin-title">{{ statusTitle }}</span>
      </div>
      <div class="chrome-builtin-actions">
        <a
          href="https://developer.chrome.com/docs/ai/prompt-api"
          target="_blank"
          rel="noopener noreferrer"
          class="chrome-builtin-doc-link"
        >
          {{ t('modelManager.localProviderHelp.docs') }}
          <ExternalLink :size="11" />
        </a>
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

    <div class="chrome-builtin-desc">{{ statusDescription }}</div>

    <NProgress
      v-if="downloadPercent !== null"
      type="line"
      :percentage="downloadPercent"
      :show-indicator="true"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ExternalLink } from '@lucide/vue'
import { NButton, NProgress } from 'naive-ui'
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

const statusTone = computed<'ready' | 'info' | 'warn' | 'muted'>(() => {
  if (availability.value === 'available') return 'ready'
  if (availability.value === 'downloadable' || availability.value === 'downloading') return 'info'
  if (availability.value === 'api-missing') return 'warn'
  return 'muted'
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
.chrome-builtin-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border-radius: var(--ui-radius-md);
  border: 1px solid var(--ui-border);
  background: var(--ui-surface-subtle);
}
.chrome-builtin-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}
.chrome-builtin-title-row {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.chrome-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}
.chrome-status-dot--ready {
  background: #2e9e5b;
}
.chrome-status-dot--info {
  background: var(--ui-accent);
}
.chrome-status-dot--warn {
  background: #e59326;
}
.chrome-status-dot--muted {
  background: var(--ui-border-strong);
}
.chrome-builtin-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--ui-text-1);
}
.chrome-builtin-desc {
  font-size: 12px;
  line-height: 1.5;
  color: var(--ui-text-2);
}
.chrome-builtin-doc-link {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  color: var(--ui-accent);
  text-decoration: none;
}
.chrome-builtin-doc-link:hover {
  text-decoration: underline;
}
.chrome-builtin-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
</style>
