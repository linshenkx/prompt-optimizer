<template>
  <span
    class="provider-brand-icon"
    :class="[`provider-brand-icon--${size}`, { 'provider-brand-icon--dark-bg': isChatGpt }]"
    :style="monogramStyle"
    aria-hidden="true"
  >
    <img v-if="isChatGpt" :src="chatgptLogo" :width="iconPx" :height="iconPx" alt="" />
    <component :is="brandComponent" v-else-if="brandComponent" :size="iconPx" />
    <span v-else class="provider-monogram">{{ monogram }}</span>
  </span>
</template>

<script setup lang="ts">
import { computed, type Component } from 'vue'
import type { LocalServiceKind, ProviderFamilyId } from '@prompt-optimizer/core'
import chatgptLogo from '../../assets/chatgpt-logo-white.svg'
import MagpieBrandIcon from '../icons/MagpieBrandIcon.vue'
import OllamaBrandIcon from '../icons/OllamaBrandIcon.vue'
import CLIProxyAPIIcon from '../icons/CLIProxyAPIIcon.vue'
import LiteLLMIcon from '../icons/LiteLLMIcon.vue'
import LlamaCppIcon from '../icons/LlamaCppIcon.vue'
import ChromeBrandIcon from '../icons/ChromeBrandIcon.vue'
import GoogleBrandIcon from '../icons/GoogleBrandIcon.vue'
import LocalServiceIcon from '../icons/LocalServiceIcon.vue'

const props = withDefaults(defineProps<{
  familyId: ProviderFamilyId | string
  localServiceKind?: LocalServiceKind
  size?: 'sm' | 'md' | 'lg'
}>(), {
  size: 'md',
})

const iconPx = computed(() => (props.size === 'sm' ? 14 : props.size === 'lg' ? 18 : 16))
const isChatGpt = computed(() => props.familyId === 'chatgpt-subscription')

const brandComponent = computed<Component | null>(() => {
  if (props.familyId === 'magpie' || props.localServiceKind === 'magpie') return MagpieBrandIcon
  if (props.familyId === 'ollama' || props.localServiceKind === 'ollama') return OllamaBrandIcon
  if (props.familyId === 'chrome-built-in') return ChromeBrandIcon
  if (props.familyId === 'gemini') return GoogleBrandIcon
  if (props.localServiceKind === 'cliproxyapi') return CLIProxyAPIIcon
  if (props.localServiceKind === 'litellm') return LiteLLMIcon
  if (props.localServiceKind === 'llamacpp') return LlamaCppIcon
  if (props.familyId === 'local-gateway') return LocalServiceIcon
  return null
})

const MONOGRAMS: Record<string, { text: string; hue: string }> = {
  openai: { text: 'OA', hue: '160' },
  anthropic: { text: 'AN', hue: '28' },
  deepseek: { text: 'DS', hue: '220' },
  zhipu: { text: 'ZP', hue: '235' },
  grok: { text: 'xA', hue: '215' },
  dashscope: { text: 'QW', hue: '250' },
  siliconflow: { text: 'SF', hue: '262' },
  openrouter: { text: 'OR', hue: '245' },
  cloudflare: { text: 'CF', hue: '30' },
  modelscope: { text: 'MS', hue: '256' },
  'volcengine-ark': { text: 'VA', hue: '208' },
  byteplus: { text: 'BP', hue: '198' },
  minimax: { text: 'MM', hue: '340' },
  'xiaomi-mimo-token-plan': { text: 'Mi', hue: '22' },
  'openai-compatible': { text: 'API', hue: '225' },
}

const meta = computed(() => MONOGRAMS[props.familyId] ?? { text: props.familyId.slice(0, 2).toUpperCase(), hue: '230' })
const monogram = computed(() => meta.value.text)

const monogramStyle = computed(() => {
  if (brandComponent.value || isChatGpt.value) return undefined
  const h = meta.value.hue
  return {
    '--brand-hue': h,
    '--brand-tint-bg': `hsla(${h}, 65%, 54%, 0.14)`,
    '--brand-tint-fg': `hsl(${h}, 58%, 42%)`,
    '--brand-tint-fg-dark': `hsl(${h}, 78%, 72%)`,
    '--brand-tint-border': `hsla(${h}, 58%, 54%, 0.26)`,
  }
})
</script>

<style scoped>
.provider-brand-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  border-radius: var(--ui-radius-sm);
  background: var(--brand-tint-bg, var(--ui-surface-well));
  color: var(--brand-tint-fg, var(--ui-text-1));
  border: 1px solid var(--brand-tint-border, var(--ui-border));
}
:global(html.dark) .provider-brand-icon,
:global(html.theme-dark) .provider-brand-icon,
:global([data-theme='dark']) .provider-brand-icon {
  color: var(--brand-tint-fg-dark, var(--ui-text-1));
}
.provider-brand-icon--sm {
  width: 22px;
  height: 22px;
  font-size: 10px;
}
.provider-brand-icon--md {
  width: 26px;
  height: 26px;
  font-size: 10px;
}
.provider-brand-icon--lg {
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
