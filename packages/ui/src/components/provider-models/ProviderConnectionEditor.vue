<template>
  <div class="provider-editor" data-testid="provider-connection-editor">
    <div class="editor-header">
      <div class="editor-header-left">
        <NButton v-if="isCompact" size="small" quaternary @click="emit('back')">
          <template #icon><ArrowLeft :size="16" /></template>
          {{ t('modelManager.providerModels.backToList') }}
        </NButton>
        <NInput
          v-model:value="draft.name"
          size="small"
          class="editor-name-input"
          :placeholder="t('modelManager.providerModels.connectionNamePlaceholder')"
          data-testid="provider-connection-name"
        />
        <NTag size="small" :bordered="false">{{ spec.name }}</NTag>
      </div>
      <div class="editor-header-right">
        <NSwitch v-model:value="draft.enabled" size="small" data-testid="provider-connection-enabled" />
        <NButton
          size="small"
          secondary
          :loading="probingConnection"
          data-testid="provider-test-connection"
          @click="emit('probeConnection')"
        >
          {{ probingConnection ? t('modelManager.providerModels.testingConnection') : t('modelManager.providerModels.testConnection') }}
        </NButton>
        <NButton
          v-if="!isSpecialReadonly"
          size="small"
          quaternary
          :disabled="!isSaved"
          @click="emit('clone')"
        >
          <template #icon><Copy :size="14" /></template>
          {{ t('modelManager.providerModels.duplicate') }}
        </NButton>
        <NPopconfirm v-if="isSaved && !isOauth" @positive-click="emit('delete')">
          <template #trigger>
            <NButton size="small" quaternary type="error" data-testid="provider-delete-connection">
              <template #icon><Trash2 :size="14" /></template>
            </NButton>
          </template>
          {{ t('modelManager.deleteConfirm') }}
        </NPopconfirm>
      </div>
    </div>

    <div class="editor-scroll">
      <NAlert
        v-if="connectionProbeResult"
        :type="connectionProbeResult.ok ? 'success' : 'error'"
        size="small"
        class="editor-banner"
      >
        <template v-if="connectionProbeResult.ok && connectionProbeResult.discoveredModelCount !== undefined">
          {{ t('modelManager.providerModels.probeModelsSuccess', { count: connectionProbeResult.discoveredModelCount, ms: connectionProbeResult.latencyMs }) }}
        </template>
        <template v-else-if="connectionProbeResult.ok">
          {{ t('modelManager.providerModels.probeSuccess', { ms: connectionProbeResult.latencyMs }) }}
        </template>
        <template v-else>
          {{ t('modelManager.providerModels.probeFailed', { error: connectionProbeResult.error || connectionProbeResult.errorCode || 'Unknown error' }) }}
        </template>
      </NAlert>

      <NAlert v-if="isOauth" type="info" size="small" class="editor-banner">
        {{ t('modelManager.providerModels.oauthManagedNotice') }}
      </NAlert>
      <NAlert v-else-if="isChromeBuiltIn" type="info" size="small" class="editor-banner">
        {{ t('modelManager.providerModels.chromeBuiltInNotice') }}
      </NAlert>

      <NCard
        v-if="!isOauth && !isChromeBuiltIn"
        size="small"
        :title="t('modelManager.providerModels.sharedCredentials')"
        class="editor-section-card"
      >
        <div class="credentials-grid">
          <div v-if="spec.regions.length > 1" class="field-row">
            <label class="field-label">{{ t('modelManager.providerModels.regionLabel') }}</label>
            <NRadioGroup v-model:value="draft.region" size="small" @update:value="handleRegionChange">
              <NRadioButton value="cn">{{ t('modelManager.providerModels.regionCn') }}</NRadioButton>
              <NRadioButton value="intl">{{ t('modelManager.providerModels.regionIntl') }}</NRadioButton>
            </NRadioGroup>
          </div>

          <div class="field-row">
            <div class="field-label-line">
              <label class="field-label">
                {{ spec.requiresApiKey ? t('modelManager.providerModels.apiKeyLabel') : t('modelManager.providerModels.apiKeyOptional') }}
              </label>
              <a
                v-if="apiKeyUrl"
                :href="apiKeyUrl"
                target="_blank"
                rel="noopener noreferrer"
                class="api-key-link"
              >
                {{ t('modelManager.providerModels.getApiKey') }}
              </a>
            </div>
            <NInput
              :value="draft.auth.apiKey || ''"
              size="small"
              type="password"
              show-password-on="click"
              :placeholder="t('modelManager.apiKeyPlaceholder')"
              data-testid="provider-api-key"
              @update:value="(val) => { draft.auth.apiKey = val }"
            />
          </div>

          <div v-if="draft.familyId === 'cloudflare'" class="field-row">
            <label class="field-label">{{ t('modelManager.providerModels.accountIdLabel') }}</label>
            <NInput
              :value="draft.auth.accountId || ''"
              size="small"
              :placeholder="t('modelManager.providerModels.accountIdPlaceholder')"
              @update:value="(val) => { draft.auth.accountId = val }"
            />
          </div>

          <div class="field-row">
            <label class="field-label">{{ t('modelManager.providerModels.baseUrlLabel') }}</label>
            <NInput
              :value="draft.baseURL || ''"
              size="small"
              :placeholder="t('modelManager.providerModels.baseUrlOfficialPlaceholder')"
              data-testid="provider-base-url"
              @update:value="(val) => { draft.baseURL = val.trim() || undefined }"
            />
            <span class="field-hint">{{ t('modelManager.providerModels.baseUrlHint') }}</span>
          </div>

          <div v-if="spec.supportsCustomHeaders" class="field-row">
            <label class="field-label">{{ t('modelManager.providerModels.customHeaders') }}</label>
            <NInput
              v-model:value="customHeadersText"
              size="small"
              type="textarea"
              :autosize="{ minRows: 2, maxRows: 4 }"
              :placeholder="t('modelManager.providerModels.customHeadersPlaceholder')"
              @blur="syncCustomHeaders"
            />
          </div>
        </div>
      </NCard>

      <div class="capabilities-section">
        <div class="capabilities-heading">{{ t('modelManager.providerModels.capabilitiesTitle') }}</div>
        <div class="capabilities-stack">
          <ModalityCapabilityCard
            v-for="modality in visibleModalities"
            :key="modality"
            :connection="draft"
            :modality="modality"
            :capability="draft.capabilities[modality]"
            :static-options="getStaticOptions(modality)"
            :dynamic-options="fetchedModels[modality] || []"
            :fetching="fetchingModality[modality]"
            :probing="modalityProbing[modality]"
            :probe-result="modalityProbeResults[modality]"
            :is-extension="isExtension"
            @toggle="(m, en) => emit('toggleModality', m, en)"
            @update-capability="(m, cap) => emit('updateCapability', m, cap)"
            @add-model="(m, id) => emit('addModel', m, id)"
            @fetch-models="(m) => emit('fetchModels', m)"
            @probe="(m, id) => emit('probeModality', m, id)"
          />
        </div>
      </div>
    </div>

    <div class="editor-footer">
      <span v-if="isDirty" class="dirty-indicator">{{ t('modelManager.providerModels.unsavedChanges') }}</span>
      <span v-else />
      <div class="editor-footer-actions">
        <NButton size="small" :disabled="!isDirty" @click="emit('discard')">
          {{ t('modelManager.providerModels.discardChanges') }}
        </NButton>
        <NButton
          size="small"
          type="primary"
          :loading="saving"
          :disabled="!isDirty && isSaved"
          data-testid="provider-save-connection"
          @click="emit('save')"
        >
          {{ t('modelManager.providerModels.saveConnection') }}
        </NButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ArrowLeft, Copy, Trash2 } from '@lucide/vue'
import { NAlert, NButton, NCard, NInput, NPopconfirm, NRadioButton, NRadioGroup, NSwitch, NTag } from 'naive-ui'
import {
  getAdapterIdForFamily,
  getProviderFamilySpec,
  type ConnectionProbeResult,
  type ConnectionRegion,
  type ModalityCapability,
  type ModalityProbeStatus,
  type ModelModality,
  type ProviderConnection,
} from '@prompt-optimizer/core'
import ModalityCapabilityCard from './ModalityCapabilityCard.vue'
import type { ModelOptionItem } from './useProviderConnectionManager'

const props = defineProps<{
  draft: ProviderConnection
  isSaved: boolean
  isDirty: boolean
  saving: boolean
  probingConnection: boolean
  connectionProbeResult: ConnectionProbeResult | null
  modalityProbing: Record<ModelModality, boolean>
  modalityProbeResults: Partial<Record<ModelModality, ModalityProbeStatus>>
  fetchedModels: Partial<Record<ModelModality, ModelOptionItem[]>>
  fetchingModality: Record<ModelModality, boolean>
  getStaticOptions: (modality: ModelModality) => ModelOptionItem[]
  isCompact: boolean
  isExtension: boolean
}>()

const emit = defineEmits<{
  (e: 'back'): void
  (e: 'save'): void
  (e: 'discard'): void
  (e: 'clone'): void
  (e: 'delete'): void
  (e: 'probeConnection'): void
  (e: 'probeModality', modality: ModelModality, modelId?: string): void
  (e: 'toggleModality', modality: ModelModality, enabled: boolean): void
  (e: 'updateCapability', modality: ModelModality, next: ModalityCapability): void
  (e: 'addModel', modality: ModelModality, modelId: string): void
  (e: 'fetchModels', modality: ModelModality): void
}>()

const { t } = useI18n()

const spec = computed(() => getProviderFamilySpec(props.draft.familyId))
const isOauth = computed(() => props.draft.authKind === 'oauth-subscription')
const isChromeBuiltIn = computed(() => props.draft.authKind === 'browser-builtin')
const isSpecialReadonly = computed(() => isOauth.value || isChromeBuiltIn.value)

const apiKeyUrl = computed(() => {
  const url = spec.value.apiKeyUrl
  if (!url) return ''
  if (typeof url === 'string') return url
  return url[props.draft.region] || url.intl || url.cn || ''
})

const visibleModalities = computed<ModelModality[]>(() => {
  const mods = [...spec.value.supportedModalities]
  // On extension, hide video card UNLESS the connection already carries imported video settings
  return mods.filter((m) => {
    if (m === 'video' && props.isExtension && !props.draft.capabilities.video) {
      return false
    }
    return true
  })
})

const customHeadersText = ref('')
watch(
  () => props.draft.id,
  () => {
    const hdrs = props.draft.auth.customHeaders
    customHeadersText.value = hdrs && Object.keys(hdrs).length > 0 ? JSON.stringify(hdrs, null, 2) : ''
  },
  { immediate: true },
)

function syncCustomHeaders() {
  const trimmed = customHeadersText.value.trim()
  if (!trimmed) {
    delete props.draft.auth.customHeaders
    return
  }
  try {
    const parsed = JSON.parse(trimmed)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const normalized: Record<string, string> = {}
      for (const [k, v] of Object.entries(parsed)) {
        if (typeof v === 'string') normalized[k] = v
      }
      props.draft.auth.customHeaders = normalized
    }
  } catch {
    // Keep user text intact so they can fix JSON syntax
  }
}

function handleRegionChange(region: ConnectionRegion) {
  props.draft.region = region
  if (props.draft.capabilities.video) {
    const nextAdapter = getAdapterIdForFamily(props.draft.familyId, region, 'video')
    if (nextAdapter) {
      props.draft.capabilities.video.adapterId = nextAdapter
    }
  }
}
</script>

<style scoped>
.provider-editor {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  background: var(--ui-surface-subtle);
}
.editor-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--ui-border);
  background: var(--ui-surface);
  flex-wrap: wrap;
}
.editor-header-left {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 220px;
  min-width: 0;
  flex-wrap: wrap;
}
.editor-header-right {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.editor-name-input {
  flex: 1 1 140px;
  min-width: 120px;
  max-width: 240px;
}
.editor-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 14px 16px 28px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.editor-banner {
  flex-shrink: 0;
}
.editor-section-card {
  border-radius: var(--ui-radius-md);
}
.credentials-grid {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.field-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.field-label-line {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.field-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--ui-text);
}
.field-hint {
  font-size: 11px;
  color: var(--ui-text-muted);
}
.api-key-link {
  font-size: 11px;
  color: var(--ui-accent, #18a058);
  text-decoration: none;
}
.api-key-link:hover {
  text-decoration: underline;
}
.capabilities-section {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.capabilities-heading {
  font-size: 12px;
  font-weight: 600;
  color: var(--ui-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}
.capabilities-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.editor-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  border-top: 1px solid var(--ui-border);
  background: var(--ui-surface, #ffffff);
  flex-shrink: 0;
  position: relative;
  z-index: 2;
}
.dirty-indicator {
  font-size: 12px;
  color: var(--ui-warning, #f0a020);
  font-weight: 500;
}
.editor-footer-actions {
  display: flex;
  gap: 8px;
}
</style>
