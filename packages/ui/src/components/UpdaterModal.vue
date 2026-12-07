<template>
  <Modal
    :model-value="modelValue"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <template #title>
      {{ t('updater.title') }}
    </template>

    <div class="updater-sections">
      <NCard size="small" embedded class="updater-card">
        <template #header>
          <NText depth="3" class="updater-caption">{{ t('updater.currentVersion') }}</NText>
        </template>
        <div class="updater-row">
          <NText v-if="state.currentVersion" strong>v{{ state.currentVersion }}</NText>
          <NText v-else type="error">{{ t('updater.versionLoadFailed') }}</NText>
        </div>
      </NCard>

      <NAlert
        v-if="showManualUpdateGuidance"
        type="warning"
        :show-icon="true"
        data-testid="macos-manual-update-guidance"
      >
        <NSpace vertical :size="6">
          <NText strong>{{ manualUpdateTitle }}</NText>
          <NText>{{ manualUpdateDescription }}</NText>
        </NSpace>
      </NAlert>

      <NAlert
        v-if="state.releasePageError"
        type="error"
        :show-icon="true"
        closable
        @close="state.releasePageError = null"
      >
        {{ state.releasePageError }}
      </NAlert>

      <NCard v-if="state.stableVersion" size="small" embedded class="updater-card">
        <template #header>
          <div class="updater-row">
            <div class="updater-heading">
              <NText class="ui-panel-title">{{ t('updater.latestStableVersion') }}</NText>
              <NTag type="success" size="small">{{ t('updater.stable') }}</NTag>
            </div>
            <NTag v-if="state.isStableVersionIgnored" size="small">
              {{ t('updater.ignored') }}
            </NTag>
            <NTag v-else-if="state.hasStableUpdate" type="error" size="small">
              {{ t('updater.hasUpdate') }}
            </NTag>
          </div>
        </template>

        <div class="updater-row">
          <NText strong>v{{ state.stableVersion }}</NText>
          <NSpace :size="8" align="center" justify="end">
            <NButton
              v-if="state.stableReleaseUrl && !isManualUpdateMode"
              size="small"
              tertiary
              @click="openStableReleaseUrl"
            >
              {{ t('updater.details') }}
            </NButton>

            <NButton
              v-if="state.hasStableUpdate && !state.isStableVersionIgnored"
              size="small"
              tertiary
              @click="handleIgnoreStableUpdate"
            >
              {{ t('updater.ignore') }}
            </NButton>

            <NButton
              v-if="state.isStableVersionIgnored"
              size="small"
              tertiary
              @click="handleUnignoreStableUpdate"
            >
              {{ t('updater.unignore') }}
            </NButton>

            <NButton
              v-if="state.hasStableUpdate"
              size="small"
              type="success"
              :disabled="state.isCheckingUpdate || (!isManualUpdateMode && state.isDownloading)"
              :loading="!isManualUpdateMode && state.isDownloadingStable"
              data-testid="stable-update-primary-action"
              @click="handleDownloadStable"
            >
              {{ stablePrimaryActionLabel }}
            </NButton>
          </NSpace>
        </div>
      </NCard>

      <NCard v-if="state.prereleaseVersion" size="small" embedded class="updater-card">
        <template #header>
          <div class="updater-row">
            <div class="updater-heading">
              <NText class="ui-panel-title">{{ t('updater.latestPrereleaseVersion') }}</NText>
              <NTag type="warning" size="small">{{ t('updater.prerelease') }}</NTag>
            </div>
            <NTag v-if="state.isPrereleaseVersionIgnored" size="small">
              {{ t('updater.ignored') }}
            </NTag>
            <NTag v-else-if="state.hasPrereleaseUpdate" type="error" size="small">
              {{ t('updater.hasUpdate') }}
            </NTag>
          </div>
        </template>

        <div class="updater-row">
          <NText strong>v{{ state.prereleaseVersion }}</NText>
          <NSpace :size="8" align="center" justify="end">
            <NButton
              v-if="state.prereleaseReleaseUrl && !isManualUpdateMode"
              size="small"
              tertiary
              @click="openPrereleaseReleaseUrl"
            >
              {{ t('updater.details') }}
            </NButton>

            <NButton
              v-if="state.hasPrereleaseUpdate && !state.isPrereleaseVersionIgnored"
              size="small"
              tertiary
              @click="handleIgnorePrereleaseUpdate"
            >
              {{ t('updater.ignore') }}
            </NButton>

            <NButton
              v-if="state.isPrereleaseVersionIgnored"
              size="small"
              tertiary
              @click="handleUnignorePrereleaseUpdate"
            >
              {{ t('updater.unignore') }}
            </NButton>

            <NButton
              v-if="state.hasPrereleaseUpdate"
              size="small"
              type="warning"
              :disabled="state.isCheckingUpdate || (!isManualUpdateMode && state.isDownloading)"
              :loading="!isManualUpdateMode && state.isDownloadingPrerelease"
              data-testid="prerelease-update-primary-action"
              @click="handleDownloadPrerelease"
            >
              {{ prereleasePrimaryActionLabel }}
            </NButton>
          </NSpace>
        </div>
      </NCard>

      <NCard v-else-if="!state.isCheckingUpdate && state.stableVersion" size="small" embedded class="updater-card">
        <template #header>
          <div class="updater-heading">
            <NText class="ui-panel-title">{{ t('updater.latestPrereleaseVersion') }}</NText>
            <NTag type="warning" size="small">{{ t('updater.prerelease') }}</NTag>
          </div>
        </template>
        <NSpace vertical :size="4">
          <NText depth="3" class="updater-caption">{{ t('updater.noPrereleaseAvailable') }}</NText>
          <NText depth="3" class="updater-caption">{{ t('updater.latestIsStable') }}</NText>
        </NSpace>
      </NCard>

      <NAlert v-if="state.lastCheckResult === 'dev-disabled'" type="info" :show-icon="true">
        {{ t('updater.devEnvironment') }}
      </NAlert>

      <NAlert
        v-if="state.lastCheckMessage && state.lastCheckResult === 'error'"
        type="error"
        :show-icon="true"
      >
        <div class="updater-message">
          <NText strong>{{ t('updater.checkFailed') }}</NText>
          <div class="whitespace-pre-wrap break-words max-h-32 overflow-y-auto">
            {{ state.lastCheckMessage }}
          </div>
        </div>
      </NAlert>

      <NAlert
        v-if="state.downloadMessage"
        :type="downloadMessageAlertType"
        :show-icon="true"
        closable
        @close="state.downloadMessage = null"
      >
        <div class="updater-message">
          <NText strong>{{ downloadMessageTitle }}</NText>
          <div class="whitespace-pre-wrap break-words">
            {{ state.downloadMessage.content }}
          </div>
        </div>
      </NAlert>

      <NSpin v-if="state.isCheckingUpdate" size="small">
        <template #description>
          {{ t('updater.checkingForUpdates') }}
        </template>
      </NSpin>

      <div v-if="state.isDownloading && !isManualUpdateMode" class="updater-message">
        <NText depth="3" class="updater-caption">{{ t('updater.downloading') }}</NText>
        <div v-if="state.downloadProgress" class="updater-message">
          <NProgress
            :percentage="Math.round(state.downloadProgress.percent)"
            status="info"
            :show-indicator="false"
            :height="8"
          />
          <NText depth="3" class="updater-caption">
            {{ Math.round(state.downloadProgress.percent) }}%
            ({{ formatBytes(state.downloadProgress.transferred) }} / {{ formatBytes(state.downloadProgress.total) }})
          </NText>
        </div>
      </div>

      <NAlert v-if="state.isDownloaded && !isManualUpdateMode" type="success" :show-icon="true">
        <div class="updater-message">
          <NText strong>{{ t('updater.downloadComplete') }}</NText>
          <NText depth="3" class="updater-caption">{{ t('updater.clickInstallToRestart') }}</NText>
          <div class="pt-2">
            <NButton type="primary" @click="handleInstallUpdate">
              {{ t('updater.installAndRestart') }}
            </NButton>
          </div>
        </div>
      </NAlert>
    </div>

    <template #footer>
      <div class="updater-footer">
        <NButton @click="$emit('update:modelValue', false)" type="default" size="medium">
          {{ t('common.close') }}
        </NButton>
        <NButton
          @click="handleCheckUpdate"
          :disabled="state.isCheckingUpdate"
          :loading="state.isCheckingUpdate"
          type="primary"
          size="medium"
        >
          {{ state.isCheckingUpdate ? t('updater.checking') : t('updater.checkNow') }}
        </NButton>
      </div>
    </template>
  </Modal>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { NAlert, NButton, NCard, NProgress, NSpace, NSpin, NTag, NText } from 'naive-ui'
import { useUpdater } from '../composables/system/useUpdater'
import Modal from './Modal.vue'

const { t } = useI18n()

interface Props {
  modelValue: boolean
}

defineProps<Props>()

defineEmits<{
  'update:modelValue': [value: boolean]
}>()

// 使用 useUpdater 管理所有更新逻辑
const {
  state,
  checkUpdate,
  installUpdate,
  ignoreUpdate,
  unignoreUpdate,
  openVersionReleaseUrl,
  downloadStableVersion,
  downloadPrereleaseVersion
} = useUpdater()

const isManualUpdateMode = computed(() => state.updateDelivery?.mode !== 'in-app')

const showManualUpdateGuidance = computed(() => (
  isManualUpdateMode.value && (state.hasStableUpdate || state.hasPrereleaseUpdate)
))

const isUpdatePolicyUnavailable = computed(() => (
  !state.updateDelivery || state.updateDelivery.reason === 'policy-unavailable'
))

const manualUpdateTitle = computed(() => (
  isUpdatePolicyUnavailable.value
    ? t('updater.updatePolicyUnavailableTitle')
    : t('updater.manualUpdateTitle')
))

const manualUpdateDescription = computed(() => (
  isUpdatePolicyUnavailable.value
    ? t('updater.updatePolicyUnavailableDescription')
    : t('updater.manualUpdateDescription')
))

const stablePrimaryActionLabel = computed(() => {
  if (isManualUpdateMode.value) return t('updater.openReleasePage')
  return state.isDownloadingStable ? t('updater.downloadingShort') : t('updater.download')
})

const prereleasePrimaryActionLabel = computed(() => {
  if (isManualUpdateMode.value) return t('updater.openReleasePage')
  return state.isDownloadingPrerelease ? t('updater.downloadingShort') : t('updater.download')
})

const downloadMessageAlertType = computed(() => {
  const type = state.downloadMessage?.type
  if (type === 'error') return 'error'
  if (type === 'warning') return 'warning'
  return 'info'
})

const downloadMessageTitle = computed(() => {
  const type = state.downloadMessage?.type
  if (type === 'error') return t('updater.downloadFailed')
  if (type === 'warning') return t('updater.warning')
  return t('updater.info')
})

// 事件处理器
const handleCheckUpdate = async () => {
  await checkUpdate()
}


const handleInstallUpdate = async () => {
  await installUpdate()
}





const openStableReleaseUrl = async () => {
  await openVersionReleaseUrl('stable')
}

const openPrereleaseReleaseUrl = async () => {
  await openVersionReleaseUrl('prerelease')
}

const handleDownloadStable = async () => {
  if (isManualUpdateMode.value) {
    await openStableReleaseUrl()
    return
  }
  await downloadStableVersion()
}

const handleDownloadPrerelease = async () => {
  if (isManualUpdateMode.value) {
    await openPrereleaseReleaseUrl()
    return
  }
  await downloadPrereleaseVersion()
}

const handleIgnoreStableUpdate = async () => {
  if (state.stableVersion) {
    await ignoreUpdate(state.stableVersion, 'stable')
  }
}

const handleIgnorePrereleaseUpdate = async () => {
  if (state.prereleaseVersion) {
    await ignoreUpdate(state.prereleaseVersion, 'prerelease')
  }
}

const handleUnignoreStableUpdate = async () => {
  await unignoreUpdate('stable')
}

const handleUnignorePrereleaseUpdate = async () => {
  await unignoreUpdate('prerelease')
}





// 格式化字节数
const formatBytes = (bytes: number) => {
  if (bytes === 0) return '0 B'
  const k = 1024
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.floor(Math.log(bytes) / Math.log(k))
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
}
</script>

<style scoped>
.updater-sections,
.updater-message {
  display: flex;
  flex-direction: column;
}

.updater-sections {
  gap: var(--ui-space-4);
}

.updater-message {
  gap: var(--ui-space-2);
}

.updater-card {
  background: var(--ui-surface-subtle);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-md);
}

.updater-heading,
.updater-row,
.updater-footer {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--ui-space-2);
}

.updater-heading {
  min-width: 0;
}

.updater-row,
.updater-footer {
  justify-content: space-between;
}

.updater-row {
  gap: var(--ui-space-3);
}

.updater-footer {
  width: 100%;
}

.updater-caption {
  color: var(--ui-text-3);
  font-size: var(--ui-text-xs);
}
</style>
