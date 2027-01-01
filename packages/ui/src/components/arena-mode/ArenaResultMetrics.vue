<template>
  <div v-if="shouldRender" class="arena-result-metrics" data-testid="arena-result-metrics">
    <ThemedTooltip placement="top-start" :show-arrow="false" padding="8px 10px">
      <div class="arena-metrics-group" tabindex="0" :aria-label="tooltipAriaLabel">
        <span v-if="ttftText" class="arena-metric-pill" data-testid="arena-metric-ttft">{{ t('arena.metrics.ttft', { value: ttftText }) }}</span>
        <span v-if="durationText" class="arena-metric-pill" data-testid="arena-metric-duration">{{ durationText }}</span>
        <span v-if="speedText" class="arena-metric-pill arena-metric-pill--accent" data-testid="arena-metric-speed">{{ t('arena.metrics.speed', { value: speedText }) }}</span>
        <span v-if="videoSpecsText" class="arena-metric-pill" data-testid="arena-metric-video-specs">{{ videoSpecsText }}</span>
      </div>
      <template #content>
        <div class="arena-metrics-tooltip">
          <div v-for="item in detailRows" :key="item.key" class="arena-metrics-row">
            <span class="arena-metrics-label">{{ item.label }}</span>
            <span class="arena-metrics-value">{{ item.value }}</span>
          </div>
        </div>
      </template>
    </ThemedTooltip>

    <span v-if="videoCostText" class="arena-metric-pill arena-metric-pill--token" data-testid="arena-metric-video-cost">
      {{ videoCostText }}
    </span>
    <ThemedTooltip v-else-if="tokenSummary" placement="top-end" :show-arrow="false" padding="8px 10px">
      <span class="arena-metric-pill arena-metric-pill--token" tabindex="0" data-testid="arena-metric-tokens">
        {{ t('arena.metrics.tokensSummary', { count: tokenSummary }) }}
      </span>
      <template #content>
        <div class="arena-metrics-tooltip">
          <div v-for="item in tokenRows" :key="item.key" class="arena-metrics-row">
            <span class="arena-metrics-label">{{ item.label }}</span>
            <span class="arena-metrics-value">{{ item.value }}</span>
          </div>
        </div>
      </template>
    </ThemedTooltip>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { computeArenaResultMetrics, type ArenaResult } from '@prompt-optimizer/core'
import ThemedTooltip from '../common/ThemedTooltip.vue'
import { formatDurationMs, formatTokenSummary, formatTokensPerSecond, formatVideoCostSummary, formatVideoSpecsSummary } from '../../utils/arena-export-shared'
import { sanitizeTokenUsage } from '../../utils/token-usage'

const props = defineProps<{
  result?: ArenaResult
}>()

const { t } = useI18n()

const metrics = computed(() => (props.result ? computeArenaResultMetrics(props.result) : null))
const normalizedUsage = computed(() => sanitizeTokenUsage(props.result?.output.tokenUsage))

const isVisibleStatus = computed(() => Boolean(props.result && props.result.status !== 'running'))
const isSuccess = computed(() => props.result?.status === 'success')

const ttftText = computed(() =>
  isSuccess.value && props.result?.model.kind === 'text' && metrics.value?.ttftMs !== null && metrics.value?.ttftMs !== undefined
    ? formatDurationMs(metrics.value.ttftMs)
    : '',
)

const durationText = computed(() =>
  metrics.value?.totalDurationMs !== null && metrics.value?.totalDurationMs !== undefined
    ? formatDurationMs(metrics.value.totalDurationMs)
    : '',
)

const speedText = computed(() =>
  isSuccess.value && metrics.value?.tokensPerSecond !== null && metrics.value?.tokensPerSecond !== undefined
    ? formatTokensPerSecond(metrics.value.tokensPerSecond)
    : '',
)

const tokenSummary = computed(() => {
  if (!isSuccess.value || !normalizedUsage.value) return ''
  const formatted = formatTokenSummary(normalizedUsage.value)
  return formatted === '-' ? '' : formatted
})

const videoSpecsText = computed(() =>
  props.result?.model.kind === 'video' ? formatVideoSpecsSummary(props.result.video) : '',
)

const videoCostText = computed(() => {
  if (props.result?.model.kind !== 'video' || !props.result.video) return ''
  const formatted = formatVideoCostSummary(props.result.video)
  return formatted || (isSuccess.value ? t('video.billAtProvider') : '')
})

const shouldRender = computed(() =>
  isVisibleStatus.value && Boolean(ttftText.value || durationText.value || speedText.value || tokenSummary.value || videoSpecsText.value || videoCostText.value),
)

const detailRows = computed(() => {
  const rows: Array<{ key: string; label: string; value: string }> = []
  const m = metrics.value
  if (!m || !props.result) return rows

  if (props.result.model.kind === 'video') {
    if (m.totalDurationMs !== null) {
      rows.push({ key: 'video-duration', label: t('arena.metrics.videoDurationLabel'), value: formatDurationMs(m.totalDurationMs) })
    }
    if (videoSpecsText.value) {
      rows.push({ key: 'video-specs', label: t('arena.metrics.videoSpecsLabel'), value: videoSpecsText.value })
    }
    if (videoCostText.value) {
      rows.push({ key: 'video-cost', label: t('arena.metrics.videoCostLabel'), value: videoCostText.value })
    }
    return rows
  }

  if (props.result.model.kind === 'image') {
    if (m.totalDurationMs !== null) {
      rows.push({ key: 'image-duration', label: t('arena.metrics.imageDurationLabel'), value: formatDurationMs(m.totalDurationMs) })
    }
    return rows
  }

  if (m.ttftMs !== null) {
    rows.push({ key: 'ttft', label: t('arena.metrics.ttftLabel'), value: formatDurationMs(m.ttftMs) })
  }
  if (m.generationDurationMs !== null) {
    rows.push({ key: 'generation', label: t('arena.metrics.generationLabel'), value: formatDurationMs(m.generationDurationMs) })
  }
  if (m.totalDurationMs !== null) {
    rows.push({ key: 'total', label: t('arena.metrics.totalLabel'), value: formatDurationMs(m.totalDurationMs) })
  }
  if (m.tokensPerSecond !== null) {
    const basis = m.speedBasis === 'generation'
      ? t('arena.metrics.speedBasisGeneration')
      : t('arena.metrics.speedBasisTotal')
    rows.push({ key: 'speed', label: `${t('arena.metrics.speedLabel')} (${basis})`, value: `${formatTokensPerSecond(m.tokensPerSecond)} tok/s` })
  }
  return rows
})

const tokenRows = computed(() => {
  const usage = normalizedUsage.value
  if (!usage) return []
  const rows: Array<{ key: string; label: string; value: string }> = []
  if (usage.inputTokens !== null) rows.push({ key: 'in', label: t('arena.metrics.input'), value: usage.inputTokens.toLocaleString() })
  if (usage.cachedInputTokens !== null && usage.cachedInputTokens > 0) {
    rows.push({ key: 'cached', label: t('arena.metrics.cached'), value: usage.cachedInputTokens.toLocaleString() })
  }
  if (usage.outputTokens !== null) rows.push({ key: 'out', label: t('arena.metrics.output'), value: usage.outputTokens.toLocaleString() })
  if (usage.totalTokens !== null) rows.push({ key: 'total', label: t('arena.metrics.total'), value: usage.totalTokens.toLocaleString() })
  return rows
})

const tooltipAriaLabel = computed(() =>
  detailRows.value.map((item) => `${item.label}: ${item.value}`).join(', '),
)
</script>

<style scoped>
.arena-result-metrics {
  flex: 0 0 auto;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 10px;
  border-top: 1px solid var(--ui-divider);
  background: var(--ui-surface-subtle);
  font-variant-numeric: tabular-nums;
}

.arena-metrics-group {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  outline: none;
}

.arena-metric-pill {
  display: inline-flex;
  align-items: center;
  font-size: 11px;
  line-height: 1.25;
  color: var(--ui-text-2);
  white-space: nowrap;
  user-select: none;
}

.arena-metric-pill--accent {
  color: var(--ui-accent);
  font-weight: 600;
}

.arena-metric-pill--token {
  opacity: 0.85;
  outline: none;
}

.arena-metric-pill--token:hover,
.arena-metric-pill--token:focus-visible,
.arena-metrics-group:hover .arena-metric-pill,
.arena-metrics-group:focus-visible .arena-metric-pill {
  opacity: 1;
}

.arena-metrics-tooltip {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 150px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.arena-metrics-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.arena-metrics-label {
  opacity: 0.82;
}

.arena-metrics-value {
  font-weight: 500;
}
</style>
