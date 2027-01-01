<template>
  <div class="provider-editor" data-testid="provider-connection-editor">
    <!-- Zone 1: Top Identity Bar -->
    <header class="editor-header">
      <div class="editor-header-left">
        <NButton
          v-if="isCompact"
          size="small"
          quaternary
          circle
          class="editor-back-btn"
          :aria-label="t('modelManager.providerModels.backToList')"
          @click="emit('back')"
        >
          <template #icon><ArrowLeft :size="16" /></template>
        </NButton>

        <ProviderBrandIcon
          :family-id="draft.familyId"
          :local-service-kind="localServiceKind"
          size="lg"
        />

        <div class="editor-identity">
          <NInput
            v-model:value="draft.name"
            size="small"
            class="editor-name-input"
            :placeholder="t('modelManager.providerModels.connectionNamePlaceholder')"
            data-testid="provider-connection-name"
          />
          <div v-if="showFamilySubtitle || spec.regions.length > 1" class="editor-subline">
            <span v-if="showFamilySubtitle" class="editor-family-label">{{ spec.name }}</span>
            <NRadioGroup
              v-if="spec.regions.length > 1"
              v-model:value="draft.region"
              size="small"
              class="region-inline-switch"
              @update:value="handleRegionChange"
            >
              <NRadioButton value="cn">CN</NRadioButton>
              <NRadioButton value="intl">Global</NRadioButton>
            </NRadioGroup>
          </div>
        </div>
      </div>

      <div class="editor-header-right">
        <NTag
          v-if="connectionProbeResult"
          size="small"
          :type="connectionProbeResult.ok ? 'success' : 'error'"
          :bordered="false"
          class="header-probe-pill"
          :title="connectionProbeResult.error"
          data-testid="provider-probe-status"
        >
          <template v-if="connectionProbeResult.ok && connectionProbeResult.discoveredModelCount !== undefined">
            {{ t('modelManager.providerModels.probeModelsShort', { count: connectionProbeResult.discoveredModelCount, ms: connectionProbeResult.latencyMs }) }}
          </template>
          <template v-else-if="connectionProbeResult.ok">
            {{ t('modelManager.providerModels.probeOkShort', { ms: connectionProbeResult.latencyMs }) }}
          </template>
          <template v-else>
            {{ shortConnectionProbeError }}
          </template>
        </NTag>

        <NButton
          size="small"
          secondary
          :loading="probingConnection"
          :disabled="probeActionDisabled"
          data-testid="provider-test-connection"
          @click="emit('probeConnection')"
        >
          {{ probingConnection ? t('modelManager.providerModels.testingConnection') : t('modelManager.providerModels.testConnection') }}
        </NButton>

        <NSwitch
          v-model:value="draft.enabled"
          size="small"
          data-testid="provider-connection-enabled"
        />

        <NDropdown
          v-if="overflowOptions.length > 0"
          trigger="click"
          placement="bottom-end"
          :options="overflowOptions"
          @select="handleOverflowAction"
        >
          <NButton
            size="small"
            quaternary
            circle
            :aria-label="t('modelManager.provider.more')"
            data-testid="provider-more-actions"
          >
            <template #icon><Ellipsis :size="15" /></template>
          </NButton>
        </NDropdown>
      </div>
    </header>

    <div class="editor-scroll">
      <!-- Zone 2: Shared Credentials / Special Provider Panel -->
      <section class="editor-zone editor-credentials">
        <template v-if="isOauth">
          <slot name="subscription-account" />
          <div class="provider-hint-strip">
            {{ t('modelManager.providerModels.oauthManagedNotice') }}
          </div>
        </template>

        <template v-else-if="isChromeBuiltIn">
          <ChromeBuiltInPanel @availability="(val) => { chromeAvailability = val }" />
        </template>

        <template v-else>
          <div class="credentials-grid" :class="{ 'credentials-grid--custom': isCustomProvider }">
            <div v-if="isCustomProvider" class="field-group field-group--full">
              <div class="field-label-row">
                <label class="field-label">{{ t('modelManager.providerModels.baseUrlLabel') }}</label>
                <ThemedTooltip :label="t('modelManager.apiUrlHint')" placement="top">
                  <button
                    type="button"
                    class="help-icon-btn"
                    :aria-label="t('modelManager.apiUrlHintAriaLabel')"
                  >
                    <CircleHelp :size="13" />
                  </button>
                </ThemedTooltip>
              </div>
              <NInput
                :value="draft.baseURL || ''"
                size="small"
                :placeholder="defaultBaseUrlPlaceholder"
                data-testid="provider-base-url"
                @update:value="(val) => { draft.baseURL = val.trim() || undefined }"
              />
              <CustomProtocolBar
                :current-protocol="currentCustomProtocol"
                :base-url="draft.baseURL"
                :detecting="detectingProtocol"
                :detect-result="protocolDetectResult"
                @select-protocol="(p) => emit('selectProtocol', p)"
                @detect="(m) => emit('detectProtocol', m)"
              />
            </div>

            <div class="field-group" :class="{ 'field-group--full': isCustomProvider }">
              <div class="field-label-row">
                <label class="field-label">
                  {{ spec.requiresApiKey ? t('modelManager.providerModels.apiKeyLabel') : t('modelManager.providerModels.apiKeyOptional') }}
                </label>
                <a
                  v-if="apiKeyUrl"
                  :href="apiKeyUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="field-action-link"
                >
                  {{ t('modelManager.providerModels.getApiKey') }}
                  <ExternalLink :size="11" />
                </a>
              </div>
              <NInput
                :value="draft.auth.apiKey || ''"
                size="small"
                type="password"
                show-password-on="click"
                :placeholder="apiKeyPlaceholder"
                data-testid="provider-api-key"
                @update:value="(val) => { draft.auth.apiKey = val }"
              />
            </div>

            <div v-if="!isCustomProvider" class="field-group">
              <div class="field-label-row">
                <label class="field-label">{{ t('modelManager.providerModels.baseUrlLabel') }}</label>
                <ThemedTooltip :label="t('modelManager.apiUrlHint')" placement="top">
                  <button
                    type="button"
                    class="help-icon-btn"
                    :aria-label="t('modelManager.apiUrlHintAriaLabel')"
                  >
                    <CircleHelp :size="13" />
                  </button>
                </ThemedTooltip>
              </div>
              <NInput
                :value="draft.baseURL || ''"
                size="small"
                :placeholder="defaultBaseUrlPlaceholder"
                data-testid="provider-base-url"
                @update:value="(val) => { draft.baseURL = val.trim() || undefined }"
              />
            </div>

            <div v-if="draft.familyId === 'cloudflare'" class="field-group field-group--full">
              <label class="field-label">{{ t('modelManager.providerModels.accountIdLabel') }}</label>
              <NInput
                :value="draft.auth.accountId || ''"
                size="small"
                :placeholder="t('modelManager.providerModels.accountIdPlaceholder')"
                @update:value="(val) => { draft.auth.accountId = val }"
              />
            </div>
          </div>

          <div v-if="providerHintText && !isCustomProvider" class="provider-hint-strip">
            {{ providerHintText }}
          </div>

          <LocalProviderHelp
            v-if="localHelpProviderId"
            :provider-id="localHelpProviderId"
            :service-kind="localServiceKind"
          />

          <div v-if="hasAdvancedConnectionOptions" class="headers-disclosure">
            <button
              type="button"
              class="disclosure-trigger"
              data-testid="toggle-custom-headers"
              @click="showAdvancedConnection = !showAdvancedConnection"
            >
              <ChevronDown
                :size="13"
                class="disclosure-chevron"
                :class="{ 'disclosure-chevron--open': showAdvancedConnection || advancedConfiguredCount > 0 }"
              />
              <span>{{ t('modelManager.providerModels.advancedConnectionToggle') }}</span>
              <span v-if="advancedConfiguredCount > 0" class="disclosure-count">{{ advancedConfiguredCount }}</span>
            </button>
            <div v-if="showAdvancedConnection || advancedConfiguredCount > 0" class="headers-disclosure-body">
              <div v-if="canConfigureTextRequestStyle" class="advanced-inline-field">
                <label class="field-label">{{ t('modelManager.providerModels.requestStyleLabel') }}</label>
                <NSelect
                  size="small"
                  clearable
                  class="advanced-request-style-select"
                  :value="currentTextRequestStyle"
                  :options="requestStyleOptions"
                  :placeholder="t('modelManager.connection.requestStyleOptions.chatCompletions')"
                  @update:value="handleRequestStyleUpdate"
                />
              </div>
              <div v-if="spec.supportsCustomHeaders" class="advanced-headers-section">
                <label v-if="canConfigureTextRequestStyle" class="field-label">{{ t('modelManager.customHeaders.label') }}</label>
                <CustomHeadersEditor
                  :model-value="draft.auth.customHeaders"
                  @update:model-value="handleCustomHeadersUpdate"
                  @valid-change="(v) => { headersValid = v }"
                />
              </div>
            </div>
          </div>
        </template>
      </section>

      <!-- Zone 3: Models & Capabilities Stage -->
      <section class="editor-zone editor-capabilities">
        <ModalityCapabilityCard
          v-if="activeModality"
          :connection="draft"
          :modality="activeModality"
          :capability="draft.capabilities[activeModality]"
          :static-options="getStaticOptions(activeModality)"
          :dynamic-options="fetchedModels[activeModality] || []"
          :fetching="fetchingModality[activeModality]"
          :batch-probing="batchProbingModality[activeModality]"
          :local-api-key-required="localApiKeyRequired"
          :model-probing="modelProbing"
          :model-probe-results="modelProbeResults"
          :probe-disabled="probeActionDisabled"
          :get-parameter-definitions="getParameterDefinitions"
          :get-capability-badges="getCapabilityBadges"
          :is-multi-modal="visibleModalities.length > 1"
          :is-extension="isExtension"
          @toggle="(m, en) => emit('toggleModality', m, en)"
          @update-capability="(m, cap) => emit('updateCapability', m, cap)"
          @add-model="(m, id) => emit('addModel', m, id)"
          @add-models="(m, ids) => emit('addModels', m, ids)"
          @fetch-models="(m) => emit('fetchModels', m)"
          @probe-model="(m, entry) => emit('probeModel', m, entry)"
          @probe-all-models="(m) => emit('probeAllModels', m)"
        >
          <template v-if="visibleModalities.length > 1" #tabs>
            <div class="modality-segment-bar" role="tablist">
              <button
                v-for="mod in visibleModalities"
                :key="mod"
                type="button"
                role="tab"
                :aria-selected="activeModality === mod"
                class="modality-segment-btn"
                :class="{ 'modality-segment-btn--active': activeModality === mod }"
                :data-testid="`modality-tab-${mod}`"
                @click="activeModality = mod"
              >
                <component :is="modalityIcons[mod]" :size="14" />
                <span>{{ modalityLabels[mod] }}</span>
                <span
                  class="modality-segment-dot"
                  :class="{ 'modality-segment-dot--on': Boolean(draft.capabilities[mod]?.enabled && (draft.capabilities[mod]?.models.length ?? 0) > 0) }"
                  aria-hidden="true"
                />
                <span class="modality-segment-count">{{ draft.capabilities[mod]?.models.length ?? 0 }}</span>
              </button>
            </div>
          </template>
        </ModalityCapabilityCard>
      </section>
    </div>

    <!-- Sticky Solid Footer -->
    <footer class="editor-footer">
      <div class="footer-status">
        <template v-if="!headersValid">
          <span class="status-dot status-dot--error" />
          <span class="status-text status-text--error">{{ t('modelManager.providerModels.invalidHeadersHint') }}</span>
        </template>
        <template v-else-if="isDirty">
          <span class="status-dot status-dot--dirty" />
          <span class="status-text">{{ t('modelManager.providerModels.unsavedChanges') }}</span>
        </template>
        <template v-else-if="isSaved">
          <span class="status-text status-text--saved">{{ t('modelManager.providerModels.savedStateHint') }}</span>
        </template>
      </div>
      <div class="editor-footer-actions">
        <NButton size="small" :disabled="!isDirty" @click="emit('discard')">
          {{ t('modelManager.providerModels.discardChanges') }}
        </NButton>
        <NButton
          size="small"
          type="primary"
          :loading="saving"
          :disabled="!headersValid || (!isDirty && isSaved)"
          data-testid="provider-save-connection"
          @click="emit('save')"
        >
          {{ t('modelManager.providerModels.saveConnection') }}
        </NButton>
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { computed, h, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  ArrowLeft,
  ChevronDown,
  CircleHelp,
  Copy,
  Ellipsis,
  ExternalLink,
  Film,
  Image as ImageIcon,
  MessageSquare,
  Trash2,
} from '@lucide/vue'
import { NButton, NDropdown, NInput, NRadioButton, NRadioGroup, NSelect, NSwitch, NTag, type DropdownOption } from 'naive-ui'
import {
  getAdapterIdForFamily,
  getProviderFamilySpec,
  resolveCustomProtocolKind,
  type ChromeBuiltInAvailability,
  type ConnectionProbeResult,
  type ConnectionRegion,
  type CustomProtocolKind,
  type EnabledModelEntry,
  type ImageParameterDefinition,
  type ModalityCapability,
  type ModelModality,
  type ParameterDefinition,
  type ProtocolDetectionResult,
  type ProviderConnection,
  type RequestStyle,
} from '@prompt-optimizer/core'
import ProviderBrandIcon from './ProviderBrandIcon.vue'
import CustomHeadersEditor from './CustomHeadersEditor.vue'
import CustomProtocolBar from './CustomProtocolBar.vue'
import ChromeBuiltInPanel from './ChromeBuiltInPanel.vue'
import ModalityCapabilityCard from './ModalityCapabilityCard.vue'
import type { ModelCapabilityBadge, ModelRowProbeResult } from './ModalityModelRow.vue'
import type { ModelOptionItem } from './useProviderConnectionManager'
import LocalProviderHelp from '../LocalProviderHelp.vue'
import ThemedTooltip from '../common/ThemedTooltip.vue'
import { getI18nErrorMessage } from '../../utils/error'

const props = defineProps<{
  draft: ProviderConnection
  isSaved: boolean
  isDirty: boolean
  saving: boolean
  probingConnection: boolean
  connectionProbeResult: ConnectionProbeResult | null
  detectingProtocol: boolean
  protocolDetectResult: ProtocolDetectionResult | null
  modelProbing: Record<string, boolean>
  modelProbeResults: Record<string, ModelRowProbeResult>
  batchProbingModality: Record<ModelModality, boolean>
  fetchedModels: Partial<Record<ModelModality, ModelOptionItem[]>>
  fetchingModality: Record<ModelModality, boolean>
  localApiKeyRequired: boolean
  preferredModality?: ModelModality
  getStaticOptions: (modality: ModelModality) => ModelOptionItem[]
  getParameterDefinitions: (
    modality: ModelModality,
    adapterId: string,
    entry: EnabledModelEntry,
  ) => readonly (ParameterDefinition | ImageParameterDefinition)[]
  getCapabilityBadges: (
    modality: ModelModality,
    adapterId: string,
    entry: EnabledModelEntry,
  ) => ModelCapabilityBadge[]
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
  (e: 'probeModel', modality: ModelModality, entry: EnabledModelEntry): void
  (e: 'probeAllModels', modality: ModelModality): void
  (e: 'selectProtocol', protocol: CustomProtocolKind): void
  (e: 'detectProtocol', probeModelId?: string): void
  (e: 'toggleModality', modality: ModelModality, enabled: boolean): void
  (e: 'updateCapability', modality: ModelModality, next: ModalityCapability): void
  (e: 'addModel', modality: ModelModality, modelId: string): void
  (e: 'addModels', modality: ModelModality, modelIds: string[]): void
  (e: 'fetchModels', modality: ModelModality): void
}>()

const { t } = useI18n()

const spec = computed(() => getProviderFamilySpec(props.draft.familyId))
const showFamilySubtitle = computed(
  () => props.draft.name.trim().toLowerCase() !== spec.value.name.trim().toLowerCase(),
)
const isOauth = computed(() => props.draft.authKind === 'oauth-subscription')
const isChromeBuiltIn = computed(() => props.draft.authKind === 'browser-builtin')
const isCustomProvider = computed(() => props.draft.familyId === 'openai-compatible')
const currentCustomProtocol = computed(() => resolveCustomProtocolKind(props.draft))
const isSpecialReadonly = computed(() => isOauth.value || isChromeBuiltIn.value)
const localServiceKind = computed(() => props.draft.capabilities.text?.meta?.localServiceKind)

const chromeAvailability = ref<ChromeBuiltInAvailability>('unavailable')
const headersValid = ref(true)
const showAdvancedConnection = ref(false)

const visibleModalities = computed<ModelModality[]>(() => {
  return spec.value.supportedModalities.filter((m) => {
    if (m === 'video' && props.isExtension && !props.draft.capabilities.video) return false
    return true
  })
})

const activeModality = ref<ModelModality>('text')

function pickDefaultModality(): ModelModality {
  if (props.preferredModality && visibleModalities.value.includes(props.preferredModality)) {
    return props.preferredModality
  }
  const firstEnabled = visibleModalities.value.find(
    (m) => props.draft.capabilities[m]?.enabled && (props.draft.capabilities[m]?.models.length ?? 0) > 0,
  )
  return firstEnabled ?? visibleModalities.value[0] ?? 'text'
}

watch(
  () => [props.draft.id, props.preferredModality] as const,
  () => {
    activeModality.value = pickDefaultModality()
    headersValid.value = true
    showAdvancedConnection.value = false
  },
  { immediate: true },
)

const modalityIcons = {
  text: MessageSquare,
  image: ImageIcon,
  video: Film,
} as const

const modalityLabels = computed(() => ({
  text: t('modelManager.providerModels.modalityText'),
  image: t('modelManager.providerModels.modalityImage'),
  video: t('modelManager.providerModels.modalityVideo'),
}))

const apiKeyUrl = computed(() => {
  const url = spec.value.apiKeyUrl
  if (!url) return ''
  if (typeof url === 'string') return url
  return url[props.draft.region] || url.intl || url.cn || ''
})

const apiKeyPlaceholder = computed(() => {
  if (props.draft.familyId === 'magpie') return t('modelManager.localProviderHelp.magpieKeyPlaceholder')
  if (props.draft.familyId === 'ollama') return t('modelManager.localProviderHelp.ollamaKeyPlaceholder')
  return spec.value.requiresApiKey
    ? t('modelManager.providerModels.apiKeyRequiredPlaceholder')
    : t('modelManager.apiKeyPlaceholder')
})

const defaultBaseUrlPlaceholder = computed(() => {
  const regionUrls = spec.value.defaultBaseURLs[props.draft.region] ?? spec.value.defaultBaseURLs.default
  const first = regionUrls?.text || regionUrls?.image || regionUrls?.video
  return first || t('modelManager.providerModels.baseUrlOfficialPlaceholder')
})

const providerHintText = computed(() => {
  const map: Partial<Record<string, string>> = {
    openai: 'modelManager.provider.openaiHint',
    dashscope: 'modelManager.provider.dashscopeHint',
    minimax: 'modelManager.provider.minimaxHint',
    'xiaomi-mimo-token-plan': 'modelManager.provider.xiaomiMimoHint',
    'openai-compatible': 'modelManager.provider.customApiHint',
    magpie: 'modelManager.localProviderHelp.magpieHint',
    ollama: 'modelManager.localProviderHelp.ollamaHint',
  }
  const key = map[props.draft.familyId]
  return key ? t(key) : ''
})

const localHelpProviderId = computed(() => {
  if (props.draft.familyId === 'magpie' || props.draft.familyId === 'ollama') return props.draft.familyId
  if (props.draft.familyId === 'local-gateway' && localServiceKind.value) return 'openai-compatible'
  return ''
})

const customHeaderCount = computed(() => Object.keys(props.draft.auth.customHeaders ?? {}).length)

const canConfigureTextRequestStyle = computed(
  () => !isCustomProvider.value && Boolean(spec.value.supportsRequestStyle) && Boolean(props.draft.capabilities.text),
)

const currentTextRequestStyle = computed<RequestStyle | null>(() => {
  const cap = props.draft.capabilities.text
  return cap?.override?.requestStyle ?? cap?.meta?.requestStyle ?? null
})

const hasAdvancedConnectionOptions = computed(
  () => Boolean(spec.value.supportsCustomHeaders) || canConfigureTextRequestStyle.value,
)

const advancedConfiguredCount = computed(
  () => customHeaderCount.value + (canConfigureTextRequestStyle.value && currentTextRequestStyle.value ? 1 : 0),
)

const requestStyleOptions = computed(() => [
  { label: t('modelManager.connection.requestStyleOptions.chatCompletions'), value: 'chat_completions' },
  { label: t('modelManager.connection.requestStyleOptions.responses'), value: 'responses' },
])

function handleRequestStyleUpdate(val: RequestStyle | null) {
  const textCap = props.draft.capabilities.text
  if (!textCap) return
  const nextMeta = { ...(textCap.meta ?? {}) }
  if (val) nextMeta.requestStyle = val
  else delete nextMeta.requestStyle
  const nextOverride = textCap.override ? { ...textCap.override } : undefined
  if (nextOverride) delete nextOverride.requestStyle
  emit('updateCapability', 'text', {
    ...textCap,
    meta: Object.keys(nextMeta).length > 0 ? nextMeta : undefined,
    override: nextOverride && Object.keys(nextOverride).length > 0 ? nextOverride : undefined,
  })
}

const probeActionDisabled = computed(
  () => isChromeBuiltIn.value && chromeAvailability.value !== 'available',
)

const shortConnectionProbeError = computed(() => {
  const res = props.connectionProbeResult
  if (!res || res.ok) return ''
  const raw = res.error || res.errorCode || t('common.error')
  const translated = getI18nErrorMessage({ message: raw, code: res.errorCode }, raw)
  return translated.length > 34 ? `${translated.slice(0, 34)}…` : translated
})

const overflowOptions = computed<DropdownOption[]>(() => {
  const items: DropdownOption[] = []
  if (!isSpecialReadonly.value && props.isSaved) {
    items.push({
      key: 'clone',
      label: t('modelManager.providerModels.duplicate'),
      icon: () => h(Copy, { size: 14 }),
    })
  }
  if (props.isSaved && !isOauth.value) {
    items.push({
      key: 'delete',
      label: t('modelManager.providerModels.delete'),
      icon: () => h(Trash2, { size: 14 }),
    })
  }
  return items
})

function handleOverflowAction(key: string) {
  if (key === 'clone') emit('clone')
  else if (key === 'delete') emit('delete')
}

function handleCustomHeadersUpdate(next: Record<string, string> | undefined) {
  if (!next || Object.keys(next).length === 0) {
    delete props.draft.auth.customHeaders
  } else {
    props.draft.auth.customHeaders = next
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
.provider-editor { display: flex; flex-direction: column; height: 100%; min-height: 0; background: var(--ui-surface); }
.editor-header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 20px; border-bottom: 1px solid var(--ui-divider); background: var(--ui-surface); flex-wrap: wrap; }
.editor-header-left { display: flex; align-items: center; gap: 10px; flex: 1 1 240px; min-width: 0; }
.editor-back-btn { margin-left: -6px; }
.editor-identity { display: flex; flex-direction: column; gap: 3px; flex: 1 1 160px; min-width: 0; }
.editor-name-input { max-width: 280px; }
.editor-name-input :deep(.n-input-wrapper) { padding-left: 6px; padding-right: 6px; }
.editor-name-input :deep(.n-input__input-el) { font-size: 15px; font-weight: 600; color: var(--ui-text-1); letter-spacing: -0.01em; }
.editor-name-input:not(:hover):not(:focus-within) { background-color: transparent !important; }
.editor-name-input:not(:hover):not(:focus-within) :deep(.n-input__border),
.editor-name-input:not(:hover):not(:focus-within) :deep(.n-input__state-border) { border-color: transparent !important; box-shadow: none !important; }
.editor-subline { display: flex; align-items: center; gap: 8px; padding-left: 6px; }
.editor-family-label { font-size: 11px; color: var(--ui-text-3); }
.region-inline-switch :deep(.n-radio-button) { height: 20px; line-height: 18px; padding: 0 8px; font-size: 11px; }
.editor-header-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.header-probe-pill { max-width: 210px; overflow: hidden; text-overflow: ellipsis; }
.editor-scroll { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; }
.editor-zone { padding: 16px 20px; }
.editor-credentials { display: flex; flex-direction: column; gap: 12px; border-bottom: 1px solid var(--ui-divider); }
.credentials-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 16px; }
.field-group { display: flex; flex-direction: column; gap: 5px; min-width: 0; }
.field-group--full { grid-column: 1 / -1; }
.field-label-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.field-label { font-size: 12px; font-weight: 500; color: var(--ui-text-2); }
.field-action-link { display: inline-flex; align-items: center; gap: 3px; font-size: 11px; color: var(--ui-accent); text-decoration: none; }
.field-action-link:hover { text-decoration: underline; }
.help-icon-btn { display: inline-flex; align-items: center; justify-content: center; padding: 2px; border: none; background: transparent; color: var(--ui-text-3); cursor: pointer; border-radius: var(--ui-radius-xs); }
.help-icon-btn:hover { color: var(--ui-text-1); }
.provider-hint-strip { font-size: 12px; line-height: 1.5; color: var(--ui-text-3); padding: 0; }
.headers-disclosure { display: flex; flex-direction: column; gap: 8px; }
.disclosure-trigger { display: inline-flex; align-items: center; gap: 6px; border: none; background: transparent; padding: 2px 0; font-size: 12px; font-weight: 500; color: var(--ui-text-2); cursor: pointer; width: fit-content; }
.disclosure-trigger:hover { color: var(--ui-text-1); }
.disclosure-chevron { transition: transform 150ms var(--ui-ease); transform: rotate(-90deg); }
.disclosure-chevron--open { transform: rotate(0deg); }
.disclosure-count { font-size: 11px; padding: 0 6px; border-radius: var(--ui-radius-pill); background: var(--ui-surface-well); color: var(--ui-text-2); font-variant-numeric: tabular-nums; }
.headers-disclosure-body { padding: 10px 12px; border: 1px solid var(--ui-border); border-radius: var(--ui-radius-md); background: var(--ui-surface-subtle); display: flex; flex-direction: column; gap: 10px; }
.advanced-inline-field { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.advanced-request-style-select { width: 220px; max-width: 100%; }
.advanced-headers-section { display: flex; flex-direction: column; gap: 6px; }
.editor-capabilities { display: flex; flex-direction: column; gap: 14px; padding-bottom: 36px; }
.modality-segment-bar { display: inline-flex; align-items: center; gap: 4px; padding: 3px; border-radius: var(--ui-radius-md); background: var(--ui-surface-well); border: 1px solid var(--ui-border); width: fit-content; max-width: 100%; flex-wrap: wrap; }
.modality-segment-btn { display: inline-flex; align-items: center; gap: 6px; padding: 5px 11px; border: none; border-radius: var(--ui-radius-sm); background: transparent; color: var(--ui-text-2); font-size: 12px; font-weight: 500; cursor: pointer; transition: background-color 140ms var(--ui-ease), color 140ms var(--ui-ease); }
.modality-segment-btn:hover { color: var(--ui-text-1); }
.modality-segment-btn--active { background: var(--ui-surface); color: var(--ui-text-1); box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06); }
.modality-segment-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--ui-border-strong); }
.modality-segment-dot--on { background: var(--ui-accent); }
.modality-segment-count { font-size: 11px; color: var(--ui-text-3); font-variant-numeric: tabular-nums; }
.editor-footer { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 20px; border-top: 1px solid var(--ui-border); background: var(--ui-surface); box-shadow: 0 -2px 8px rgba(0, 0, 0, 0.04); flex-shrink: 0; position: relative; z-index: 2; }
.footer-status { display: flex; align-items: center; gap: 6px; min-width: 0; }
.status-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }
.status-dot--dirty { background: #e59326; }
.status-dot--error { background: #d03050; }
.status-text { font-size: 12px; color: var(--ui-text-2); }
.status-text--saved { color: var(--ui-text-3); }
.status-text--error { color: #d03050; }
.editor-footer-actions { display: flex; gap: 8px; flex-shrink: 0; }
@media (max-width: 720px) {
  .editor-header { padding: 10px 14px; }
  .editor-zone { padding: 14px; }
  .credentials-grid { grid-template-columns: minmax(0, 1fr); }
  .editor-footer { padding: 10px 14px; }
}
</style>
