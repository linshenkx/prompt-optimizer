<template>
  <div class="custom-protocol-block" data-testid="custom-protocol-bar">
    <div class="protocol-pills" role="radiogroup" :aria-label="t('modelManager.providerModels.protocolLabel')">
      <button
        v-for="item in protocolOptions"
        :key="item.value"
        type="button"
        role="radio"
        :aria-checked="currentProtocol === item.value"
        class="protocol-pill"
        :class="{ 'protocol-pill--active': currentProtocol === item.value }"
        :data-testid="`protocol-pill-${item.value}`"
        @click="emit('selectProtocol', item.value)"
      >
        {{ item.label }}
      </button>
    </div>

    <div class="protocol-detect-row">
      <NButton
        size="tiny"
        secondary
        :loading="detecting"
        :disabled="!baseUrl?.trim()"
        data-testid="detect-protocol-btn"
        @click="emit('detect', probeModelInput.trim() || undefined)"
      >
        <template #icon><Sparkles :size="12" /></template>
        {{ detecting ? t('modelManager.providerModels.detectingProtocol') : t('modelManager.providerModels.detectProtocol') }}
      </NButton>

      <NInput
        v-model:value="probeModelInput"
        size="tiny"
        clearable
        class="protocol-probe-model-input"
        :placeholder="t('modelManager.providerModels.detectProbeModelPlaceholder')"
        data-testid="detect-protocol-model-input"
      />
    </div>

    <div
      v-if="detectResult"
      class="protocol-detect-feedback"
      :class="{
        'protocol-detect-feedback--ok': detectResult.ok,
        'protocol-detect-feedback--warn': !detectResult.ok && detectResult.authRejected,
        'protocol-detect-feedback--err': !detectResult.ok && !detectResult.authRejected,
      }"
      data-testid="detect-protocol-feedback"
    >
      <template v-if="detectResult.ok && detectResult.protocol">
        <span v-if="detectResult.urlChanged && detectResult.normalizedBaseURL">
          {{
            t('modelManager.providerModels.detectSuccessFixedUrl', {
              protocol: protocolLabel(detectResult.protocol),
              url: detectResult.normalizedBaseURL,
              ms: detectResult.latencyMs,
            })
          }}
        </span>
        <span v-else>
          {{
            t('modelManager.providerModels.detectSuccess', {
              protocol: protocolLabel(detectResult.protocol),
              ms: detectResult.latencyMs,
            })
          }}
        </span>
      </template>
      <template v-else-if="detectResult.authRejected && detectResult.protocol">
        {{
          t('modelManager.providerModels.detectAuthRejected', {
            protocol: protocolLabel(detectResult.protocol),
          })
        }}
      </template>
      <template v-else>
        {{ t('modelManager.providerModels.detectFailed', { error: detectResult.error || t('common.error') }) }}
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Sparkles } from '@lucide/vue'
import { NButton, NInput } from 'naive-ui'
import type { CustomProtocolKind, ProtocolDetectionResult } from '@prompt-optimizer/core'

defineProps<{
  currentProtocol: CustomProtocolKind
  baseUrl?: string
  detecting: boolean
  detectResult: ProtocolDetectionResult | null
}>()

const emit = defineEmits<{
  (e: 'selectProtocol', protocol: CustomProtocolKind): void
  (e: 'detect', probeModelId?: string): void
}>()

const { t } = useI18n()
const probeModelInput = ref('')

const protocolOptions = computed<Array<{ value: CustomProtocolKind; label: string }>>(() => [
  { value: 'openai-chat', label: t('modelManager.providerModels.protocolOpenAIChat') },
  { value: 'openai-responses', label: t('modelManager.providerModels.protocolOpenAIResponses') },
  { value: 'anthropic', label: t('modelManager.providerModels.protocolAnthropic') },
  { value: 'gemini', label: t('modelManager.providerModels.protocolGemini') },
])

function protocolLabel(protocol: CustomProtocolKind): string {
  return protocolOptions.value.find((o) => o.value === protocol)?.label ?? protocol
}
</script>

<style scoped>
.custom-protocol-block {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.protocol-pills {
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  padding: 2px;
  border-radius: var(--ui-radius-sm);
  background: var(--ui-surface-well);
  width: fit-content;
  max-width: 100%;
}
.protocol-pill {
  border: none;
  background: transparent;
  color: var(--ui-text-2);
  font-size: 11px;
  font-weight: 500;
  padding: 4px 10px;
  border-radius: calc(var(--ui-radius-sm) - 2px);
  cursor: pointer;
  transition: background-color 140ms var(--ui-ease), color 140ms var(--ui-ease);
}
.protocol-pill:hover {
  color: var(--ui-text-1);
}
.protocol-pill--active {
  background: var(--ui-surface);
  color: var(--ui-text-1);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06);
}
.protocol-detect-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.protocol-probe-model-input {
  flex: 1 1 180px;
  min-width: 150px;
  max-width: 300px;
}
.protocol-detect-feedback {
  font-size: 11px;
  line-height: 1.45;
  padding: 6px 10px;
  border-radius: var(--ui-radius-sm);
  word-break: break-all;
}
.protocol-detect-feedback--ok {
  color: #1c7c48;
  background: rgba(46, 158, 91, 0.1);
}
.protocol-detect-feedback--warn {
  color: #b45309;
  background: rgba(245, 158, 11, 0.12);
}
.protocol-detect-feedback--err {
  color: #c22845;
  background: rgba(208, 48, 80, 0.1);
}
:global(html.dark) .protocol-detect-feedback--ok,
:global(html.theme-dark) .protocol-detect-feedback--ok,
:global([data-theme='dark']) .protocol-detect-feedback--ok {
  color: #63e2b7;
}
:global(html.dark) .protocol-detect-feedback--warn,
:global(html.theme-dark) .protocol-detect-feedback--warn,
:global([data-theme='dark']) .protocol-detect-feedback--warn {
  color: #f2c97d;
}
:global(html.dark) .protocol-detect-feedback--err,
:global(html.theme-dark) .protocol-detect-feedback--err,
:global([data-theme='dark']) .protocol-detect-feedback--err {
  color: #e88080;
}
</style>
