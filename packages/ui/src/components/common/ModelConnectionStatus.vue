<template>
  <span class="connection-status-dot" :class="state" role="img" :aria-label="label" :title="label" />
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

const props = defineProps<{ enabled: boolean; configured: boolean }>()
const { t } = useI18n()
const state = computed(() => props.configured ? (props.enabled ? 'enabled' : 'disabled') : 'unconfigured')
const labels = {
  enabled: 'modelManager.enabled',
  disabled: 'modelManager.disabled',
  unconfigured: 'dataManager.remote.connectionStatus.unconfigured',
}
const label = computed(() => t(labels[state.value]))
</script>

<style scoped>
.connection-status-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-inline-end: var(--ui-space-2);
  vertical-align: middle;
  background: var(--ui-border-strong);
}
.connection-status-dot.enabled { background: var(--ui-success); }
.connection-status-dot.disabled { background: var(--ui-warning); }
</style>
