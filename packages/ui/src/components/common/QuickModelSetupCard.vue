<template>
  <section
    class="quick-model-setup"
    :class="{
      'quick-model-setup--compact': compact,
      'quick-model-setup--docked': docked && !compact,
    }"
    data-testid="quick-model-setup-card"
    :aria-label="t('modelManager.quickSetup.title')"
  >
    <!-- Top Studio Card: aligned flush with the left Original Prompt card -->
    <div class="quick-model-setup__card quick-model-setup__setup-card">
      <header class="quick-model-setup__card-header">
        <span class="quick-model-setup__eyebrow">
          <UiSparkles :size="13" aria-hidden="true" />
          {{ t('modelManager.quickSetup.eyebrow') }}
        </span>
        <NButton
          quaternary
          :size="compact ? 'tiny' : 'small'"
          class="quick-model-setup__later"
          data-testid="quick-model-setup-dismiss"
          @click="handleDismiss"
        >
          {{ t('modelManager.quickSetup.later') }}
        </NButton>
      </header>

      <div class="quick-model-setup__intro">
        <h3 class="quick-model-setup__title">
          {{ t('modelManager.quickSetup.title') }}
        </h3>
        <ul class="quick-model-setup__reasons">
          <li class="quick-model-setup__reason">
            <UiCpu :size="14" class="quick-model-setup__reason-icon" aria-hidden="true" />
            <span class="quick-model-setup__desc">
              <strong class="quick-model-setup__reason-lead">{{ t('modelManager.quickSetup.reasonLlmLabel') }}</strong>
              <span class="quick-model-setup__reason-sep" aria-hidden="true">·</span>
              <span>{{ t('modelManager.quickSetup.reasonLlmText') }}</span>
            </span>
          </li>
          <li class="quick-model-setup__reason">
            <UiShieldCheck :size="14" class="quick-model-setup__reason-icon" aria-hidden="true" />
            <span class="quick-model-setup__desc">
              <strong class="quick-model-setup__reason-lead">{{ t('modelManager.quickSetup.reasonLocalLabel') }}</strong>
              <span class="quick-model-setup__reason-sep" aria-hidden="true">·</span>
              <span>{{ t('modelManager.quickSetup.reasonLocalText') }}</span>
            </span>
          </li>
        </ul>
      </div>

      <div class="quick-model-setup__field">
        <div class="quick-model-setup__field-head">
          <label class="quick-model-setup__label" :for="inputId">
            {{ t('modelManager.quickSetup.apiKeyLabel') }}
            <span v-if="!compact" class="quick-model-setup__provider-hint">
              · {{ t('modelManager.quickSetup.providerHint') }}
            </span>
          </label>
          <NButton
            text
            size="small"
            type="primary"
            class="quick-model-setup__key-link"
            data-testid="quick-model-setup-get-key"
            @click="handleOpenApiKeyPage"
          >
            {{ t('modelManager.quickSetup.getApiKey') }}
            <template #icon>
              <UiExternalLink :size="13" aria-hidden="true" />
            </template>
          </NButton>
        </div>

        <div class="quick-model-setup__input-row">
          <NInput
            v-model:value="apiKey"
            class="quick-model-setup__key-input"
            :size="compact || docked ? 'medium' : 'large'"
            :input-props="apiKeyInputProps"
            type="password"
            show-password-on="click"
            :placeholder="t('modelManager.quickSetup.apiKeyPlaceholder')"
            :disabled="submitting"
            :status="errorMessage ? 'error' : undefined"
            data-testid="quick-model-setup-key-input"
            @keydown="handleKeydown"
          />
          <NButton
            type="primary"
            class="quick-model-setup__submit"
            :size="compact || docked ? 'medium' : 'large'"
            :block="compact"
            :loading="verifying"
            :disabled="!canSubmit || submitting"
            data-testid="quick-model-setup-submit"
            @click="handleVerifyAndEnable"
          >
            {{ verifying ? t('modelManager.quickSetup.verifying') : t('modelManager.quickSetup.verifyAndEnable') }}
          </NButton>
        </div>

        <div
          v-if="errorMessage"
          class="quick-model-setup__error"
          role="alert"
          data-testid="quick-model-setup-error"
        >
          <NText type="error" class="quick-model-setup__error-text">
            {{ errorMessage }}
          </NText>
          <div v-if="verificationFailed" class="quick-model-setup__fallback-actions">
            <NButton
              size="tiny"
              secondary
              :loading="savingAnyway"
              :disabled="submitting"
              data-testid="quick-model-setup-save-anyway"
              @click="handleSaveAnyway"
            >
              {{ t('modelManager.quickSetup.saveAnyway') }}
            </NButton>
          </div>
        </div>
      </div>

      <footer class="quick-model-setup__footer">
        <span v-if="!compact" class="quick-model-setup__other-hint">
          {{ t('modelManager.quickSetup.otherModelsHint') }}
        </span>
        <NButton
          text
          size="small"
          class="quick-model-setup__other"
          data-testid="quick-model-setup-other-models"
          @click="emit('open-model-manager')"
        >
          <span>{{ t('modelManager.quickSetup.otherModels') }}</span>
          <UiArrowRight :size="13" aria-hidden="true" />
        </NButton>
      </footer>
    </div>

    <!-- Bottom Studio Card (full standalone desktop mode only) -->
    <div v-if="!compact && !docked" class="quick-model-setup__card quick-model-setup__workflow-card">
      <div class="quick-model-setup__workflow-head">
        <span class="quick-model-setup__workflow-title">
          {{ t('modelManager.quickSetup.workflowTitle') }}
        </span>
      </div>

      <div class="quick-model-setup__steps">
        <article class="quick-model-setup__step">
          <div class="quick-model-setup__step-icon" aria-hidden="true">
            <UiWand2 :size="16" />
          </div>
          <h4 class="quick-model-setup__step-title">{{ t('modelManager.quickSetup.step1Title') }}</h4>
          <p class="quick-model-setup__step-desc">{{ t('modelManager.quickSetup.step1Desc') }}</p>
        </article>

        <article class="quick-model-setup__step">
          <div class="quick-model-setup__step-icon" aria-hidden="true">
            <UiColumns2 :size="16" />
          </div>
          <h4 class="quick-model-setup__step-title">{{ t('modelManager.quickSetup.step2Title') }}</h4>
          <p class="quick-model-setup__step-desc">{{ t('modelManager.quickSetup.step2Desc') }}</p>
        </article>

        <article class="quick-model-setup__step">
          <div class="quick-model-setup__step-icon" aria-hidden="true">
            <UiRefreshCw :size="16" />
          </div>
          <h4 class="quick-model-setup__step-title">{{ t('modelManager.quickSetup.step3Title') }}</h4>
          <p class="quick-model-setup__step-desc">{{ t('modelManager.quickSetup.step3Desc') }}</p>
        </article>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, inject, onUnmounted, ref, watch, type InputHTMLAttributes, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NInput, NText } from 'naive-ui'
import {
  ArrowRight as UiArrowRight,
  Columns2 as UiColumns2,
  Cpu as UiCpu,
  ExternalLink as UiExternalLink,
  RefreshCw as UiRefreshCw,
  ShieldCheck as UiShieldCheck,
  Sparkles as UiSparkles,
  Wand2 as UiWand2,
} from '@lucide/vue'
import type { TextModelConfig } from '@prompt-optimizer/core'
import type { AppServices } from '../../types/services'
import { useToast } from '../../composables/ui/useToast'
import { getI18nErrorMessage } from '../../utils/error'
import { openExternalUrl } from '../../utils/open-external-url'
import { isComposingKeyEvent, isSubmitShortcut } from '../../utils/keyboard-shortcuts'
import { dismissQuickModelSetup, quickModelSetupDismissed } from '../../composables/model/useQuickModelSetupState'

const DEEPSEEK_ID = 'deepseek'
const DEEPSEEK_API_KEY_URL = 'https://platform.deepseek.com/api_keys'
const DEEPSEEK_DEFAULT_BASE_URL = 'https://api.deepseek.com'

interface Props {
  compact?: boolean
  docked?: boolean
}

withDefaults(defineProps<Props>(), {
  compact: false,
  docked: false,
})

const emit = defineEmits<{
  configured: []
  dismiss: []
  'open-model-manager': []
}>()

const { t } = useI18n()
const toast = useToast()
const services = inject<Ref<AppServices | null>>('services', ref(null))
const notifyTextModelsUpdated = inject<(() => Promise<void>) | null>('notifyTextModelsUpdated', null)

const inputId = `quick-deepseek-key-${Math.random().toString(36).slice(2, 8)}`
const apiKeyInputProps = {
  id: inputId,
  name: 'deepseek-api-key',
  autocomplete: 'new-password',
  spellcheck: false,
  'data-1p-ignore': 'true',
  'data-lpignore': 'true',
  'data-bwignore': 'true',
} as InputHTMLAttributes
const apiKey = ref('')
const verifying = ref(false)
const savingAnyway = ref(false)
const verificationFailed = ref(false)
const errorMessage = ref('')
let activeAttemptId = 0
let isUnmounted = false

onUnmounted(() => {
  isUnmounted = true
  activeAttemptId += 1
})

const isAttemptActive = (attemptId: number): boolean =>
  attemptId === activeAttemptId && !isUnmounted && !quickModelSetupDismissed.value

const submitting = computed(() => verifying.value || savingAnyway.value)
const canSubmit = computed(() => apiKey.value.trim().length > 0)

watch(apiKey, () => {
  if (errorMessage.value) {
    errorMessage.value = ''
    verificationFailed.value = false
  }
})

const buildDeepSeekConfig = async (
  rawApiKey: string,
  existingOverride?: TextModelConfig | null,
): Promise<{ existing: TextModelConfig | null; config: TextModelConfig }> => {
  const mgr = services.value?.modelManager
  const registry = services.value?.textAdapterRegistry
  if (!mgr) {
    throw new Error(t('modelManager.noModelsAvailable'))
  }

  const existing =
    existingOverride !== undefined
      ? existingOverride
      : ((await mgr.getModel(DEEPSEEK_ID)) as TextModelConfig | null)
  const adapter = registry?.getAdapter?.(DEEPSEEK_ID)
  // Always derive provider identity and official endpoint from the built-in adapter (never
  // from imported/existing providerMeta) so a newly pasted official key can never be routed
  // to an untrusted custom host.
  const providerMeta = adapter?.getProvider?.() ?? {
    id: DEEPSEEK_ID,
    name: 'DeepSeek',
    description: 'DeepSeek OpenAI-compatible models',
    requiresApiKey: true,
    defaultBaseURL: DEEPSEEK_DEFAULT_BASE_URL,
    supportsDynamicModels: true,
    apiKeyUrl: DEEPSEEK_API_KEY_URL,
    connectionSchema: {
      required: ['apiKey'],
      optional: ['baseURL'],
      fieldTypes: { apiKey: 'string', baseURL: 'string' },
    },
  }
  const adapterModels = adapter?.getModels?.() ?? []
  const modelMeta =
    (existing?.modelMeta?.providerId === DEEPSEEK_ID ? existing.modelMeta : undefined) ??
    adapterModels[0] ?? {
      id: 'deepseek-flash',
      name: 'DeepSeek Flash',
      description: 'DeepSeek model',
      providerId: DEEPSEEK_ID,
      capabilities: { supportsTools: true, supportsReasoning: true, maxContextLength: 1000000 },
      parameterDefinitions: [],
      defaultParameterValues: { thinking_type: 'disabled' },
    }

  const officialBaseURL = providerMeta.defaultBaseURL || DEEPSEEK_DEFAULT_BASE_URL

  const config: TextModelConfig = {
    ...(existing ?? {}),
    id: DEEPSEEK_ID,
    name: existing?.name || 'DeepSeek',
    enabled: true,
    providerId: DEEPSEEK_ID,
    modelId: modelMeta.id,
    providerMeta,
    modelMeta,
    connectionConfig: {
      baseURL: officialBaseURL,
      apiKey: rawApiKey,
    },
    paramOverrides: {
      ...(existing?.paramOverrides ?? {}),
    },
  }

  return { existing, config }
}

const buildReplacementConnectionConfig = (
  existing: TextModelConfig | null,
  verifiedConnection: TextModelConfig['connectionConfig'],
): TextModelConfig['connectionConfig'] => {
  const cleared: Record<string, unknown> = {}
  if (existing?.connectionConfig) {
    for (const key of Object.keys(existing.connectionConfig)) {
      if (!(key in verifiedConnection)) {
        cleared[key] = undefined
      }
    }
  }
  return {
    ...cleared,
    ...verifiedConnection,
  }
}

const dispatchGlobalTextModelRefresh = async () => {
  if (notifyTextModelsUpdated) {
    await notifyTextModelsUpdated()
    return
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('basic-workspace-refresh-text-models'))
    window.dispatchEvent(new Event('pro-workspace-refresh-text-models'))
    window.dispatchEvent(new Event('image-workspace-refresh-text-models'))
    window.dispatchEvent(new Event('video-workspace-refresh-models'))
  }
}

const persistDeepSeekConfig = async (
  rawApiKey: string,
  attemptId: number,
  verifiedConfig?: TextModelConfig,
) => {
  const mgr = services.value?.modelManager
  if (!mgr) {
    throw new Error(t('modelManager.noModelsAvailable'))
  }
  if (!isAttemptActive(attemptId)) return

  const latest = (await mgr.getModel(DEEPSEEK_ID)) as TextModelConfig | null
  if (!isAttemptActive(attemptId)) return

  // If another workspace/tab already enabled DeepSeek with a key while this request was
  // in flight, avoid clobbering that newer configuration and just sync UI state.
  if (latest?.enabled && latest.connectionConfig?.apiKey) {
    await dispatchGlobalTextModelRefresh()
    if (isAttemptActive(attemptId)) {
      emit('configured')
    }
    return
  }

  const configToSave = verifiedConfig ?? (await buildDeepSeekConfig(rawApiKey, latest)).config
  if (!isAttemptActive(attemptId)) return

  if (latest) {
    await mgr.updateModel(DEEPSEEK_ID, {
      ...configToSave,
      connectionConfig: buildReplacementConnectionConfig(latest, configToSave.connectionConfig),
    })
  } else {
    await mgr.addModel(DEEPSEEK_ID, configToSave)
  }
  await services.value?.providerConnectionManager?.reconcileFromLegacyStorage?.()
  if (!isAttemptActive(attemptId)) return
  await dispatchGlobalTextModelRefresh()
  if (!isAttemptActive(attemptId)) return
  toast.success(t('modelManager.quickSetup.successMessage'))
  emit('configured')
}

const handleVerifyAndEnable = async () => {
  const trimmedKey = apiKey.value.trim()
  if (!trimmedKey) {
    errorMessage.value = t('modelManager.quickSetup.apiKeyRequired')
    return
  }
  const mgr = services.value?.modelManager
  const llm = services.value?.llmService
  if (!mgr || !llm) {
    errorMessage.value = t('modelManager.noModelsAvailable')
    return
  }

  const attemptId = ++activeAttemptId
  verifying.value = true
  errorMessage.value = ''
  verificationFailed.value = false

  try {
    const { config } = await buildDeepSeekConfig(trimmedKey)
    if (!isAttemptActive(attemptId)) return
    await llm.testConnection(DEEPSEEK_ID, {
      providerId: DEEPSEEK_ID,
      modelId: config.modelMeta.id,
      paramOverrides: { ...(config.paramOverrides ?? {}) },
      connectionConfig: { ...config.connectionConfig },
    })
    if (!isAttemptActive(attemptId)) return
    await persistDeepSeekConfig(trimmedKey, attemptId, config)
  } catch (error) {
    if (!isAttemptActive(attemptId)) return
    const detail = getI18nErrorMessage(error, t('common.error'))
    errorMessage.value = t('modelManager.quickSetup.verifyFailed', { error: detail })
    verificationFailed.value = true
  } finally {
    if (attemptId === activeAttemptId && !isUnmounted) {
      verifying.value = false
    }
  }
}

const handleSaveAnyway = async () => {
  const trimmedKey = apiKey.value.trim()
  if (!trimmedKey || submitting.value) return
  const attemptId = ++activeAttemptId
  savingAnyway.value = true
  errorMessage.value = ''
  try {
    if (!isAttemptActive(attemptId)) return
    await persistDeepSeekConfig(trimmedKey, attemptId)
  } catch (error) {
    if (!isAttemptActive(attemptId)) return
    const detail = getI18nErrorMessage(error, t('common.error'))
    errorMessage.value = t('modelManager.updateFailed', { error: detail })
  } finally {
    if (attemptId === activeAttemptId && !isUnmounted) {
      savingAnyway.value = false
    }
  }
}

const handleOpenApiKeyPage = () => {
  const registry = services.value?.textAdapterRegistry
  const url = registry?.getAdapter?.(DEEPSEEK_ID)?.getProvider?.()?.apiKeyUrl || DEEPSEEK_API_KEY_URL
  void openExternalUrl(url, { logPrefix: 'QuickModelSetupCard' })
}

const handleDismiss = () => {
  activeAttemptId += 1
  verifying.value = false
  savingAnyway.value = false
  dismissQuickModelSetup()
  emit('dismiss')
}

const handleKeydown = (event: KeyboardEvent) => {
  if (isComposingKeyEvent(event) || event.repeat) return
  if (event.key === 'Enter' && (!event.altKey && !event.shiftKey)) {
    if (isSubmitShortcut(event) || (!event.ctrlKey && !event.metaKey)) {
      event.preventDefault()
      if (canSubmit.value && !submitting.value) {
        void handleVerifyAndEnable()
      }
    }
  }
}
</script>

<style scoped>
.quick-model-setup {
  display: flex;
  flex-direction: column;
  gap: var(--ui-space-3);
  width: 100%;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  container-type: inline-size;
}

.quick-model-setup--compact {
  height: auto;
  margin-bottom: var(--ui-space-2);
  container-type: normal;
}

.quick-model-setup--docked {
  height: auto;
  flex: none;
  max-height: min(46vh, 340px);
  overflow-y: auto;
  overscroll-behavior: contain;
}

.quick-model-setup--docked .quick-model-setup__setup-card {
  gap: var(--ui-space-3);
  padding: var(--ui-space-3) var(--ui-space-4);
}

.quick-model-setup--docked .quick-model-setup__title {
  font-size: var(--ui-text-md);
}

.quick-model-setup--docked .quick-model-setup__reasons {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--ui-space-2) var(--ui-space-4);
}

@container (max-width: 560px) {
  .quick-model-setup--docked .quick-model-setup__reasons {
    grid-template-columns: minmax(0, 1fr);
    gap: 5px;
  }
}

.quick-model-setup--docked .quick-model-setup__desc {
  font-size: var(--ui-text-xs);
  line-height: 1.45;
}

.quick-model-setup--docked .quick-model-setup__footer {
  padding-top: var(--ui-space-2);
}

.quick-model-setup__card {
  display: flex;
  flex-direction: column;
  width: 100%;
  border-radius: var(--ui-radius-lg);
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  box-shadow: var(--ui-shadow-panel);
  box-sizing: border-box;
}

.quick-model-setup__setup-card {
  flex: none;
  gap: var(--ui-space-4);
  padding: var(--ui-space-4) var(--ui-space-5);
  border-color: var(--ui-accent-border);
  background:
    linear-gradient(
      180deg,
      color-mix(in srgb, var(--ui-accent) 4.5%, var(--ui-surface)) 0%,
      var(--ui-surface) 96px
    );
}

.quick-model-setup--compact .quick-model-setup__setup-card {
  gap: var(--ui-space-3);
  padding: var(--ui-space-3) var(--ui-space-4);
  border-radius: var(--ui-radius-md);
}

.quick-model-setup__card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ui-space-2);
}

.quick-model-setup__eyebrow {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: var(--ui-radius-pill);
  background: var(--ui-accent-soft);
  color: var(--ui-accent);
  font-size: var(--ui-text-xs);
  font-weight: 600;
  line-height: 1.5;
}

.quick-model-setup__later {
  color: var(--ui-text-2);
}

.quick-model-setup__intro {
  display: flex;
  flex-direction: column;
  gap: var(--ui-space-2);
}

.quick-model-setup__title {
  margin: 0;
  font-size: var(--ui-text-lg);
  font-weight: 650;
  line-height: 1.35;
  color: var(--ui-text-1);
  letter-spacing: -0.01em;
}

.quick-model-setup--compact .quick-model-setup__title {
  font-size: var(--ui-text-md);
}

.quick-model-setup__reasons {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.quick-model-setup__reason {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.quick-model-setup__reason-icon {
  margin-top: 3px;
  color: var(--ui-accent);
  flex-shrink: 0;
}

.quick-model-setup__desc {
  margin: 0;
  font-size: var(--ui-text-sm);
  line-height: 1.55;
  color: var(--ui-text-2);
}

.quick-model-setup--compact .quick-model-setup__desc {
  font-size: var(--ui-text-xs);
}

.quick-model-setup__reason-lead {
  font-weight: 600;
  color: var(--ui-text-1);
}

.quick-model-setup__reason-sep {
  margin-inline: 5px;
  color: var(--ui-text-3);
}

.quick-model-setup__field {
  display: flex;
  flex-direction: column;
  gap: var(--ui-space-2);
}

.quick-model-setup__field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--ui-space-2);
}

.quick-model-setup__label {
  font-size: var(--ui-text-sm);
  font-weight: 600;
  color: var(--ui-text-1);
}

.quick-model-setup--compact .quick-model-setup__label {
  font-size: var(--ui-text-xs);
  color: var(--ui-text-2);
}

.quick-model-setup__provider-hint {
  font-weight: 400;
  font-size: var(--ui-text-xs);
  color: var(--ui-text-3);
}

.quick-model-setup__key-link {
  font-size: var(--ui-text-xs);
  font-weight: 500;
}

.quick-model-setup__input-row {
  display: flex;
  align-items: stretch;
  gap: var(--ui-space-2);
}

.quick-model-setup__key-input {
  flex: 1 1 auto;
  min-width: 0;
}

.quick-model-setup__submit {
  flex: none;
  min-width: 144px;
}

.quick-model-setup--compact .quick-model-setup__input-row {
  flex-direction: column;
}

.quick-model-setup--compact .quick-model-setup__submit {
  min-width: 0;
}

@container (max-width: 520px) {
  .quick-model-setup__input-row {
    flex-direction: column;
  }

  .quick-model-setup__submit {
    width: 100%;
    min-width: 0;
  }
}

.quick-model-setup__error {
  display: flex;
  flex-direction: column;
  gap: var(--ui-space-2);
  padding: var(--ui-space-2) var(--ui-space-3);
  border-radius: var(--ui-radius-md);
  background: var(--ui-error-soft);
  border: 1px solid color-mix(in srgb, var(--ui-error) 28%, var(--ui-border));
}

.quick-model-setup__error-text {
  font-size: var(--ui-text-xs);
  line-height: 1.5;
  word-break: break-word;
  max-height: 96px;
  overflow-y: auto;
}

.quick-model-setup__fallback-actions {
  display: flex;
  justify-content: flex-end;
}

.quick-model-setup__footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--ui-space-2);
  padding-top: var(--ui-space-3);
  border-top: 1px solid var(--ui-divider);
}

.quick-model-setup--compact .quick-model-setup__footer {
  justify-content: flex-end;
  padding-top: var(--ui-space-2);
}

.quick-model-setup__other-hint {
  font-size: var(--ui-text-xs);
  color: var(--ui-text-3);
}

.quick-model-setup__other {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--ui-text-xs);
  font-weight: 500;
  color: var(--ui-accent);
}

.quick-model-setup__workflow-card {
  flex: 1 1 auto;
  min-height: 0;
  padding: var(--ui-space-4) var(--ui-space-5);
  gap: var(--ui-space-4);
  overflow: auto;
}

.quick-model-setup__workflow-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: var(--ui-space-3);
  border-bottom: 1px solid var(--ui-divider);
}

.quick-model-setup__workflow-title {
  font-size: var(--ui-text-sm);
  font-weight: 600;
  color: var(--ui-text-1);
}

.quick-model-setup__steps {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--ui-space-3);
}

@container (max-width: 620px) {
  .quick-model-setup__steps {
    grid-template-columns: minmax(0, 1fr);
  }
}

.quick-model-setup__step {
  display: flex;
  flex-direction: column;
  gap: var(--ui-space-2);
  padding: var(--ui-space-4);
  border-radius: var(--ui-radius-md);
  background: var(--ui-surface-subtle);
  border: 1px solid var(--ui-divider);
}

.quick-model-setup__step-icon {
  width: 32px;
  height: 32px;
  border-radius: var(--ui-radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--ui-accent-soft);
  color: var(--ui-accent);
}

.quick-model-setup__step-title {
  margin: 0;
  font-size: var(--ui-text-sm);
  font-weight: 600;
  line-height: 1.4;
  color: var(--ui-text-1);
}

.quick-model-setup__step-desc {
  margin: 0;
  font-size: var(--ui-text-xs);
  line-height: 1.6;
  color: var(--ui-text-2);
}
</style>
