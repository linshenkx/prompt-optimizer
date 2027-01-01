<template>
  <span
    class="provider-brand-icon"
    :class="[`provider-brand-icon--${size}`, { 'provider-brand-icon--dark-bg': isChatGpt }]"
    aria-hidden="true"
  >
    <img v-if="isChatGpt" :src="chatgptLogo" :width="iconPx" :height="iconPx" alt="" />
    <component :is="brandComponent" v-else-if="brandComponent" :size="iconPx" />
    <ProviderCloudSvgIcon v-else-if="hasOfficialCloudLogo" :family-id="familyId" :size="iconPx" />
    <span v-else class="provider-monogram">{{ monogram }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed, type Component } from 'vue'
import { Box, Server } from '@lucide/vue'
import type { LocalServiceKind, ProviderFamilyId } from '@prompt-optimizer/core'
import chatgptLogo from '../../assets/chatgpt-logo-white.svg'
import MagpieBrandIcon from '../icons/MagpieBrandIcon.vue'
import OllamaBrandIcon from '../icons/OllamaBrandIcon.vue'
import CLIProxyAPIIcon from '../icons/CLIProxyAPIIcon.vue'
import LiteLLMIcon from '../icons/LiteLLMIcon.vue'
import LlamaCppIcon from '../icons/LlamaCppIcon.vue'
import ChromeBrandIcon from '../icons/ChromeBrandIcon.vue'
import ProviderCloudSvgIcon from '../icons/ProviderCloudSvgIcon.vue'

const OFFICIAL_CLOUD_FAMILIES = new Set<string>([
  'openai',
  'anthropic',
  'gemini',
  'deepseek',
  'grok',
  'dashscope',
  'volcengine-ark',
  'byteplus',
  'minimax',
  'zhipu',
  'openrouter',
  'fal',
  'siliconflow',
  'cloudflare',
  'modelscope',
  'xiaomi-mimo-token-plan',
])

const props = withDefaults(defineProps<{
  familyId: ProviderFamilyId | string
  localServiceKind?: LocalServiceKind
  size?: 'sm' | 'md' | 'lg'
}>(), {
  size: 'md',
})

const iconPx = computed(() => (props.size === 'sm' ? 14 : props.size === 'lg' ? 19 : 16))
const isChatGpt = computed(() => props.familyId === 'chatgpt-subscription')
const hasOfficialCloudLogo = computed(() => OFFICIAL_CLOUD_FAMILIES.has(props.familyId))

const brandComponent = computed<Component | null>(() => {
  if (props.familyId === 'magpie' || props.localServiceKind === 'magpie') return MagpieBrandIcon
  if (props.familyId === 'ollama' || props.localServiceKind === 'ollama') return OllamaBrandIcon
  if (props.familyId === 'chrome-built-in') return ChromeBrandIcon
  if (props.localServiceKind === 'cliproxyapi') return CLIProxyAPIIcon
  if (props.localServiceKind === 'litellm') return LiteLLMIcon
  if (props.localServiceKind === 'llamacpp') return LlamaCppIcon
  if (props.familyId === 'local-gateway') return Server
  if (props.familyId === 'openai-compatible') return Box
  return null
})

const monogram = computed(() => props.familyId.slice(0, 2).toUpperCase())
</script>

<style scoped>
.provider-brand-icon {
  --brand-icon-size: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-radius: var(--ui-radius-sm);
  background: var(--ui-surface-well);
  color: var(--ui-text-1);
  border: 1px solid var(--ui-divider);
}
.provider-brand-icon :deep(svg),
.provider-brand-icon > img {
  width: var(--brand-icon-size);
  height: var(--brand-icon-size);
  flex-shrink: 0;
  display: block;
}
.provider-brand-icon--sm {
  --brand-icon-size: 14px;
  width: 22px;
  height: 22px;
  font-size: 10px;
}
.provider-brand-icon--md {
  --brand-icon-size: 16px;
  width: 26px;
  height: 26px;
  font-size: 10px;
}
.provider-brand-icon--lg {
  --brand-icon-size: 19px;
  width: 32px;
  height: 32px;
  font-size: 11px;
  border-radius: var(--ui-radius-md);
}
.provider-brand-icon--dark-bg {
  background: #171717;
  border-color: rgba(255, 255, 255, 0.12);
}
.provider-monogram {
  font-weight: 700;
  letter-spacing: -0.02em;
  line-height: 1;
}
</style>
