<template>
  <ManagementModalShell
    :show="show"
    :title="t('dataManager.title')"
    class="data-manager-modal"
    compact-class="data-manager--compact"
    width="calc(100vw - 32px)"
    max-width="960px"
    :compact-style="dataManagerModalStyle"
    auto-focus
    @update:show="(value: boolean) => !value && close()"
  >
    <template #header-extra>
      <DocHelpButton topic="data" test-id="data-manager-help-button" />
    </template>
    <div
      v-if="remoteProgress.active || isExporting || isImporting"
      class="task-global-progress"
      role="status"
      aria-live="polite"
    >
      <NProgress
        v-if="remoteProgress.active"
        type="line"
        :percentage="remoteProgress.percent"
        :show-indicator="false"
      />
      <NText>{{
        remoteProgress.active
          ? remoteProgress.message
          : t(isExporting ? 'common.exporting' : 'common.importing')
      }}</NText>
    </div>
    <div
      ref="scrollShell"
      class="data-manager-scroll-shell task-stack"
      data-testid="data-manager-overview"
    >
      <NAlert
        v-if="showBackupReminderBanner"
        type="warning"
        :bordered="false"
        class="backup-reminder-banner"
        data-testid="backup-reminder-banner"
      >
        {{ backupReminderBannerMessage }}
      </NAlert>
      <DeviceOverview />
      <LocalFilesPanel />
      <CloudBackupsPanel />
    </div>
  </ManagementModalShell>
  <NModal
    :show="showRemoteImportCode"
    class="data-manager-code-modal"
    preset="card"
    :title="t('dataManager.remote.importCode.exportTitle')"
    :style="{ width: 'calc(100vw - 32px)', maxWidth: '480px' }"
    @update:show="
      (value: boolean) => {
        showRemoteImportCode = value
        if (!value) exportedRemoteImportCode = ''
      }
    "
  >
    <div class="remote-import-code-panel">
      <NText depth="3">{{ t('dataManager.remote.importCode.secretNotice') }}</NText>
      <NInput
        :value="exportedRemoteImportCode"
        type="textarea"
        readonly
        :autosize="{ minRows: 3, maxRows: 5 }"
        data-testid="remote-import-code-output"
      />
      <NButton secondary data-testid="remote-import-code-copy" @click="copyRemoteImportCode">
        {{ t('dataManager.remote.importCode.copy') }}
      </NButton>
      <NText>{{ t('dataManager.remote.importCode.webAddress') }}</NText>
      <NInput
        v-model:value="remoteImportWebAddress"
        placeholder="https://…"
        data-testid="remote-import-code-web-address"
      />
      <NText depth="3">{{ t('dataManager.remote.importCode.webAddressHelp') }}</NText>
      <div
        v-if="remoteImportQrUrl"
        class="remote-import-code-qr"
        data-testid="remote-import-code-qr"
      >
        <NQrCode
          :value="remoteImportQrUrl"
          :size="256"
          :padding="16"
          type="svg"
          error-correction-level="M"
        />
      </div>
      <NText v-else depth="3">{{ t('dataManager.remote.importCode.qrUnavailable') }}</NText>
    </div>
  </NModal>
</template>
<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, provide, reactive, ref, toRefs, watch, type Ref } from 'vue'
import { NAlert, NButton, NText, NProgress, NInput, NQrCode } from 'naive-ui'
import NModal from './common/AdaptiveModal.vue'
import ManagementModalShell from './common/ManagementModalShell.vue'
import DocHelpButton from './common/DocHelpButton.vue'
import DeviceOverview from './data-manager/DeviceOverview.vue'
import LocalFilesPanel from './data-manager/LocalFilesPanel.vue'
import CloudBackupsPanel from './data-manager/CloudBackupsPanel.vue'
import {
  useDataManager,
  type DataManagerProps,
  type DataManagerEmits,
} from './data-manager/useDataManager'
import { dataManagerKey } from './data-manager/context'
import type { AppServices } from '../types/services'
import {
  DATA_BACKUP_REMINDER_THRESHOLD_DAYS,
  DATA_BACKUP_STATUS_EVENT,
  evaluateDataBackupReminderForServices,
  getDaysSinceLastBackup,
  loadDataBackupStatus,
  recordDataBackupReminderSeen,
  type DataBackupKind,
} from '../utils/data-backup-reminder'
import './data-manager/data-manager.css'
const props = defineProps<DataManagerProps>()
const emit = defineEmits<DataManagerEmits>()
const controller = reactive(useDataManager(props, emit))
provide(dataManagerKey, controller)
const services = inject<Ref<AppServices | null>>('services', ref(null))
const showBackupReminderBanner = ref(false)
const reminderDays = ref<number | null>(null)
const reminderKind = ref<DataBackupKind | undefined>(undefined)
let bannerBackupAt: string | undefined

const syncBannerOnBackup = () => {
  if (!showBackupReminderBanner.value) return
  const status = loadDataBackupStatus()
  if (status.lastBackupAt && status.lastBackupAt !== bannerBackupAt) {
    showBackupReminderBanner.value = false
  }
}

onMounted(() => {
  if (typeof window !== 'undefined') {
    window.addEventListener(DATA_BACKUP_STATUS_EVENT, syncBannerOnBackup)
  }
})

onUnmounted(() => {
  if (typeof window !== 'undefined') {
    window.removeEventListener(DATA_BACKUP_STATUS_EVENT, syncBannerOnBackup)
  }
})

watch(
  () => props.show,
  async (visible) => {
    if (!visible) {
      showBackupReminderBanner.value = false
      return
    }
    const status = loadDataBackupStatus()
    const due = await evaluateDataBackupReminderForServices(services.value)
    if (!props.show || !due) return
    bannerBackupAt = status.lastBackupAt
    reminderDays.value = getDaysSinceLastBackup(status)
    reminderKind.value = status.lastBackupKind
    showBackupReminderBanner.value = true
    recordDataBackupReminderSeen()
  },
  { immediate: true },
)

const {
  t,
  scrollShell,
  dataManagerModalStyle,
  isExporting,
  isImporting,
  showRemoteImportCode,
  exportedRemoteImportCode,
  remoteImportWebAddress,
  remoteImportQrUrl,
  remoteProgress,
  copyRemoteImportCode,
  close,
} = toRefs(controller)

const backupReminderBannerMessage = computed(() => {
  const days = reminderDays.value ?? DATA_BACKUP_REMINDER_THRESHOLD_DAYS
  const key =
    reminderKind.value === 'cloud'
      ? 'dataManager.backupReminder.bannerCloud'
      : reminderKind.value === 'local'
        ? 'dataManager.backupReminder.bannerLocal'
        : 'dataManager.backupReminder.bannerGeneric'
  return t.value(key, { days })
})
</script>
