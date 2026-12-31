<template>
  <NCard
    :bordered="false"
    class="output-display-core h-full"
    :class="{ 'output-display--flow': fitContent }"
    content-class="output-display-content"
    content-style="padding: 0; height: 100%; max-height: 100%; display: flex; flex-direction: column; overflow: hidden;"
    :data-testid="testId"
  >
    <NFlex class="output-display-stack" vertical>
      <div v-if="isStreaming || loading" class="ui-stream-bar output-streaming-bar" aria-hidden="true" />
      <!-- 统一顶层工具栏 -->
      <NFlex ref="toolbarRef" v-if="showToolbar && hasToolbar && (!fitContent || hasContent || hasReasoning)" class="output-display-toolbar" :class="{ 'output-display-toolbar--narrow': foldViewControls }" justify="space-between" align="center" :wrap="true" :size="foldViewControls ? [4, 4] : [8, 6]">
        <!-- 左侧：视图控制按钮组 -->
        <NDropdown v-if="foldViewControls" trigger="click" :options="[
          { key: 'render', label: t('common.preview') },
          { key: 'source', label: t('common.source') },
          ...(isActionEnabled('diff') && originalContent ? [{ key: 'diff', label: t('common.compare') }] : []),
        ]" @select="selectCompactView">
          <NButton quaternary size="small" data-testid="output-view-menu" class="output-view-menu">
            {{ t(internalViewMode === 'render' ? 'common.preview' : internalViewMode === 'diff' ? 'common.compare' : 'common.source') }}
            <NIcon size="12" style="margin-left: 3px"><ChevronDown /></NIcon>
          </NButton>
        </NDropdown>
        <div v-else class="output-view-modes">
          <NButton
            @click="internalViewMode = 'render'"
            data-testid="output-view-preview"
            :aria-pressed="internalViewMode === 'render'"
            quaternary
            size="small"
          >
            {{ t('common.preview') }}
          </NButton>
          <NButton
            @click="internalViewMode = 'source'"
            :data-testid="testId ? `${testId}-view-source` : 'output-view-source'"
            :aria-pressed="internalViewMode === 'source'"
            quaternary
            size="small"
          >
            {{ t('common.source') }}
          </NButton>
          <NButton
            v-if="isActionEnabled('diff') && originalContent"
            @click="internalViewMode = 'diff'"
            :aria-pressed="internalViewMode === 'diff'"
            quaternary
            size="small"
          >
            {{ t('common.compare') }}
          </NButton>
        </div>
        
        <!-- 右侧：操作按钮 -->
        <NFlex align="center" :wrap="true" :size="foldViewControls ? 2 : 4" class="output-toolbar-actions">
          <slot name="toolbar-right-extra"></slot>
          <NDropdown v-if="foldActionControls && (isActionEnabled('copy') || isActionEnabled('favorite'))" trigger="click"
            :options="compactActionOptions" @select="handleCompactAction">
            <NButton quaternary circle size="small" :aria-label="t('workspace.moreOptions')" data-testid="output-compact-actions">
              <template #icon><UiEllipsis aria-hidden="true" :size="18" /></template>
            </NButton>
          </NDropdown>
          <template v-if="!foldActionControls">
          <NButton
            v-if="isActionEnabled('favorite')"
            :aria-label="t('favorites.dialog.saveTitle')"
            :title="t('favorites.dialog.saveTitle')"
            :data-testid="testId ? `${testId}-favorite` : 'output-favorite'"
            :disabled="!hasContent"
            @click="handleFavorite"
            size="small"
            quaternary
            circle
          >
            <template #icon>
              <NIcon :size="16">
                <Star />
              </NIcon>
            </template>
          </NButton>
          <div
            v-if="isActionEnabled('copy')"
            class="output-copy-split-button"
            :class="{ 'is-disabled': !hasContent }"
            role="group"
            :aria-label="activeCopyActionTitle"
          >
            <NButton
              :data-testid="testId ? `${testId}-copy-action` : 'output-copy-action'"
              class="output-copy-split-primary"
              @click="handlePrimaryCopyAction"
              size="small"
              quaternary
              :disabled="!hasContent"
              :title="activeCopyActionTitle"
              :aria-label="activeCopyActionTitle"
            >
              <template #icon>
                <NIcon :size="16">
                  <component :is="activeCopyActionIcon" />
                </NIcon>
              </template>
            </NButton>
            <NDropdown
              trigger="click"
              :options="copyActionOptions"
              @select="handleCopyActionSelect"
            >
              <NButton
                :data-testid="testId ? `${testId}-copy-action-menu` : 'output-copy-action-menu'"
                class="output-copy-split-menu"
                size="small"
                quaternary
                :disabled="!hasContent"
                :title="t('copyOpen.selectAction')"
                :aria-label="t('copyOpen.selectAction')"
              >
                <template #icon>
                  <NIcon :size="16">
                    <Copy class="output-copy-menu-icon" />
                    <ChevronDown class="output-copy-menu-chevron" />
                  </NIcon>
                </template>
              </NButton>
            </NDropdown>
          </div>
          </template>
          <NButton
            v-if="enableStop !== false && liveDocument && documentPhase === 'streaming'"
            size="small"
            quaternary
            circle
            class="output-stop-button"
            :title="t('common.outputStop')"
            :aria-label="t('common.outputStop')"
            data-testid="output-stop"
            @click="liveDocument.interrupt()"
          >
            <template #icon>
              <NIcon :size="12">
                <Square fill="currentColor" />
              </NIcon>
            </template>
          </NButton>
          <NButton
            v-if="isActionEnabled('fullscreen')"
            :aria-label="t('common.expand')"
            @click="handleFullscreen"
            size="small"
            quaternary
            circle
          >
            <template #icon>
              <NIcon :size="16">
                <UiMaximize2 />
              </NIcon>
            </template>
          </NButton>
        </NFlex>
      </NFlex>

      <!-- 推理内容区域 -->
      <NFlex v-if="shouldShowReasoning" class="output-reasoning-section" :class="{ 'output-reasoning-section--streaming': isReasoningStreaming }" style="flex: 0 0 auto;">
        <NCollapse v-model:expanded-names="reasoningExpandedNames" class="output-reasoning-collapse" style="width: 100%;">
          <NCollapseItem name="reasoning">
            <template #header>
              <NFlex justify="space-between" align="center" style="width: 100%;">
                <NText class="output-reasoning-title">
                  {{ t('common.reasoning') }}
                </NText>
                <span
                  v-if="isReasoningStreaming"
                  class="ui-live-dot"
                  role="status"
                  :aria-label="t('common.generating')"
                />
              </NFlex>
            </template>
            
            <NScrollbar class="reasoning-content" ref="reasoningContentRef" style="max-height: clamp(160px, 28vh, 360px); overflow: auto;">
              <OutputSourceView
                v-if="liveDocument && isStreaming && hasReasoning"
                :document="liveDocument"
                :suspended="previewSuspended"
                field="reasoning"
                wrap-lines
                style="height: clamp(160px, 28vh, 360px); flex: none;"
              />
              <MarkdownRenderer
                v-else-if="displayReasoning"
                :content="displayReasoning"
                :streaming="isStreaming"
                :disableInternalScroll="true"
                wrap-lines
                class="prose-sm max-w-none px-3 py-2"
              />
              <NSpace v-else-if="isStreaming" class="text-sm italic px-3 py-2">
                <NText depth="3">{{ t('common.generatingReasoning') }}</NText>
              </NSpace>
            </NScrollbar>
          </NCollapseItem>
        </NCollapse>
      </NFlex>
      <!-- 主要内容区域 -->
      <NFlex class="output-display-body" vertical style="flex: 1; min-height: 0; max-height: 100%; overflow: hidden;">
        <NText v-if="documentPhase === 'cancelled' || documentPhase === 'capacity' || documentPhase === 'failed'" role="status" depth="3">
          {{ t(documentPhase === 'capacity' ? 'common.outputCapacity' : documentPhase === 'failed' ? 'common.outputFailed' : 'common.outputCancelled') }}
        </NText>
        <!-- 对比模式 -->
        <NFlex v-if="!isStreaming && internalViewMode === 'diff' && content && originalContent" vertical style="flex:1; min-height:0">
          <template v-if="diffFallback">
            <NText depth="3">{{ t('common.outputSourceFallback') }}</NText>
            <NText depth="3">{{ t('promptOptimizer.originalPrompt') }}</NText>
            <OutputSourceView :content="originalContent" />
            <NText depth="3">{{ t('prompt.optimized') }}</NText>
            <OutputSourceView :content="content" />
          </template>
          <TextDiffUI v-else :originalText="originalContent" :optimizedText="content" :compareResult="compareResult" class="w-full" style="height:100%; min-height:0; overflow:auto" />
        </NFlex>

        <!-- 原文模式 -->
        <template v-else-if="internalViewMode === 'source' || isStreaming">
          <pre v-if="fitContent && mode === 'readonly' && !isStreaming && content.length <= 16384" class="output-source-text">{{ content || placeholder }}</pre>
          <OutputSourceView
            v-else-if="mode === 'readonly' || isStreaming"
            :document="isStreaming ? liveDocument : undefined"
            :suspended="previewSuspended"
            :content="content"
            :fit-content="fitContent"
          />
          <!-- 🆕 Pro 模式：使用变量感知输入框 -->
          <VariableAwareInput
            v-else-if="shouldEnableVariables && variableData"
            :model-value="content"
            @update:model-value="handleSourceInput"
            :readonly="mode !== 'editable' || isStreaming"
            :placeholder="placeholder"
            :autosize="true"
            v-bind="variableData"
            @variable-extracted="handleVariableExtracted"
            @add-missing-variable="handleAddMissingVariable"
            style="height: 100%; min-height: 0;"
          />

          <!-- Basic/Image 模式：使用普通输入框 -->
          <NInput
            v-else
            :value="content"
            @input="handleSourceInput"
            :readonly="mode !== 'editable' || isStreaming"
            type="textarea"
            :placeholder="placeholder"
            :autosize="fitContent ? { minRows: 5, maxRows: 24 } : { minRows: 10 }"
            style="height: 100%; min-height: 0;"
          />
        </template>


        <!-- 渲染模式（默认） -->
        <NFlex v-else
          class="output-display-render"
          vertical
          :align="displayContent ? 'stretch' : 'center'"
          :justify="displayContent ? 'start' : 'center'"
          style="flex: 1; min-height: 0; overflow: hidden;"
        >
          <template v-if="displayContent && renderContentType === 'source'">
            <NText depth="3">{{ t('common.outputSourceFallback') }}</NText>
            <OutputSourceView :content="content" :fit-content="fitContent" />
          </template>
          <XmlRenderer
            v-else-if="displayContent && renderContentType === 'xml'"
            :content="displayContent"
            style="flex: 1; min-height: 0; overflow: auto;"
          />
          <MarkdownRenderer
            v-else-if="displayContent"
            :disable-internal-scroll="fitContent"
            :content="displayContent"
            :html-previews="allowHtmlPreviews"
            :expand-preview="expandPreview"
            :suspended="previewSuspended"
            :streaming="isStreaming"
            style="flex: 1; min-height: 0; overflow: auto;"
          />
          <StudioEmptyState
            v-else-if="!loading && !isStreaming"
            :icon="Sparkles"
            :description="placeholder || t('common.noContent')"
            compact
          />
          <NText  v-else class="ml-2">{{ placeholder || t('common.loading') }}</NText>
        </NFlex>
      </NFlex>

      <div
        v-if="showTokenUsageFooter"
        class="output-display-token-footer"
        :data-testid="testId ? `${testId}-token-usage` : 'output-token-usage'"
      >
        <ThemedTooltip placement="top-end" :show-arrow="false" padding="8px 10px">
          <span class="output-token-usage-pill" tabindex="0" :aria-label="tokenUsageAriaLabel">
            {{ tokenUsageSummary }}
          </span>
          <template #content>
            <div class="output-token-usage-tooltip">
              <div v-for="item in tokenUsageDetailItems" :key="item.key" class="output-token-usage-row">
                <span class="output-token-usage-label">{{ item.label }}</span>
                <span class="output-token-usage-value">{{ item.value }}</span>
              </div>
            </div>
          </template>
        </ThemedTooltip>
      </div>

    </NFlex>
  </NCard>
</template>

<script setup lang="ts">
import { Ellipsis as UiEllipsis, Maximize2 as UiMaximize2, ChevronDown, Copy, Sparkles, Square, Star } from '@lucide/vue'
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount, inject, h, type Ref } from 'vue'
import { useElementSize } from '@vueuse/core'

import { useI18n } from 'vue-i18n'
import {
  NCard, NButton, NIcon, NCollapse, NCollapseItem,
  NInput, NScrollbar, NFlex, NText, NSpace, NDropdown,
  type DropdownOption
} from 'naive-ui'
import StudioEmptyState from './common/StudioEmptyState.vue'
import ThemedTooltip from './common/ThemedTooltip.vue'
import { useToast } from '../composables/ui/useToast'
import { useClipboard } from '../composables/ui/useClipboard'
import MarkdownRenderer from './MarkdownRenderer.vue'
import XmlRenderer from './XmlRenderer.vue'
import OutputSourceView from './OutputSourceView.vue'
import { getOutputDocument, type OutputRecord, type OutputPhase } from '../utils/output-document'
import { extractHtmlCandidate } from '../utils/html-preview'
import TextDiffUI from './TextDiff.vue'
import type { CompareResult, ICompareService, LLMTokenUsage } from '@prompt-optimizer/core'
import { resolveDisplayTotalTokens, sanitizeTokenUsage } from '../utils/token-usage'
import { VariableAwareInput } from './variable-extraction'
import { useTemporaryVariables } from '../composables/variable/useTemporaryVariables'
import { useVariableAwareInputBridge } from '../composables/variable/useVariableAwareInputBridge'
import { useVariableManager } from '../composables/prompt/useVariableManager'
import type { AppServices } from '../types/services'
import { router as routerInstance } from '../router'
import { isValidXmlContent, fitsXmlRenderBudget } from '../utils/xml-renderer'
import { createMarkdownOutputClient } from '../utils/markdown-output-client'
import {
  buildCopyOpenActionUrl,
  COPY_OPEN_ACTIONS,
  DEFAULT_COPY_OPEN_ACTION_ID,
  getCopyOpenAction,
  readCopyOpenActionFromSession,
  writeCopyOpenActionToSession,
  type CopyOpenActionId,
} from '../utils/copy-open-action'
import { copyOpenActionIconMap } from '../utils/copy-open-icons'
import { openExternalUrl } from '../utils/open-external-url'

type ActionName = 'fullscreen' | 'diff' | 'copy' | 'edit' | 'reasoning' | 'favorite'

const { t } = useI18n()
const { copyText } = useClipboard()

const message = useToast()

// 🆕 注入 services（用于变量管理）
const services = inject<Ref<AppServices | null>>('services') ?? ref<AppServices | null>(null)

// 移除收藏状态管理(改由父组件处理)

// 组件 Props
interface Props {
  fitContent?: boolean
  showToolbar?: boolean
  initialViewMode?: 'render' | 'source' | 'diff'
  previewSuspended?: boolean
  expandPreview?: boolean
  // 内容相关
  content?: string
  outputRecord?: OutputRecord
  originalContent?: string
  reasoning?: string

  /** E2E/测试定位用的 data-testid（挂在组件根节点） */
  testId?: string
  
  // 显示模式
  mode: 'readonly' | 'editable'
  reasoningMode?: 'show' | 'hide' | 'auto'
  
  // 功能开关
  enabledActions?: ActionName[]
  
  // 样式配置
  height?: string | number
  placeholder?: string
  
  // 状态
  loading?: boolean
  enableStop?: boolean
  streaming?: boolean
  tokenUsage?: LLMTokenUsage | null
  showTokenUsage?: boolean
  
  // 服务
  compareService?: ICompareService
}

const props = withDefaults(defineProps<Props>(), {
  showToolbar: true,
  enableStop: true,
  content: '',
  originalContent: '',
  reasoning: '',
  testId: undefined,
  mode: 'readonly',
  initialViewMode: 'render',
  reasoningMode: 'auto',
  enabledActions: () => ['fullscreen', 'diff', 'copy', 'edit', 'reasoning', 'favorite'],
  height: '100%',
  placeholder: '',
  tokenUsage: null,
  showTokenUsage: true
})

const testId = computed(() => props.testId || undefined)
const toolbarRef = ref<HTMLElement>()
const { width: toolbarWidth } = useElementSize(toolbarRef)
// The same output can fill a phone or occupy one narrow comparison column.
// Keep desktop copy/action buttons directly accessible; only flow/mobile mode folds actions into a menu.
const foldViewControls = computed(() =>
  props.fitContent ? toolbarWidth.value < 320 : toolbarWidth.value > 0 && toolbarWidth.value < 235
)
const foldActionControls = computed(() => props.fitContent && toolbarWidth.value < 400)

// 事件定义
const emit = defineEmits<{
  'update:content': [content: string]
  'update:reasoning': [reasoning: string]
  'copy': [content: string, type: 'content' | 'reasoning' | 'all']
  'fullscreen': []
  'edit-start': []
  'edit-end': []
  'reasoning-toggle': [expanded: boolean]
  'view-change': [mode: 'base' | 'diff']
  'save-favorite': [data: { content: string; originalContent?: string }]
}>()

// 🆕 变量管理功能（Pro / Image 模式）
// 当前架构以路由为单一真源；不要依赖 legacy 的 Preference-based functionMode。
const routeFunctionMode = computed<'basic' | 'pro' | 'image'>(() => {
  const path = routerInstance.currentRoute.value.path || ''
  if (path.startsWith('/pro')) return 'pro'
  if (path.startsWith('/image')) return 'image'
  return 'basic'
})

const shouldEnableVariables = computed(() => routeFunctionMode.value === 'pro' || routeFunctionMode.value === 'image')

// ==================== 变量管理 Composables ====================
// 临时变量管理器（全局单例）
const tempVars = useTemporaryVariables()

// ✅ 无条件调用，composable 内部会等待 services.preferenceService 准备就绪
const globalVarsManager = useVariableManager(services)

const {
  variableInputData: variableData,
  handleVariableExtracted,
  handleAddMissingVariable,
} = useVariableAwareInputBridge({
  enabled: shouldEnableVariables,
  isReady: globalVarsManager.isReady,
  globalVariables: globalVarsManager.customVariables,
  temporaryVariables: tempVars.temporaryVariables,
  allVariables: globalVarsManager.allVariables,
  saveGlobalVariable: (name, value) => globalVarsManager.addVariable(name, value),
  saveTemporaryVariable: (name, value) => tempVars.setVariable(name, value),
  logPrefix: 'OutputDisplayCore',
})

// 内部状态
type ScrollbarLike = {
  scrollTo: (options: { top: number; behavior?: ScrollBehavior }) => void
}

const reasoningContentRef = ref<ScrollbarLike | null>(null)
const userHasManuallyToggledReasoning = ref(false)

// 新的视图状态机
const internalViewMode = ref<'render' | 'source' | 'diff'>(props.initialViewMode)
const selectCompactView = (key: string) => {
  if (key === 'render' || key === 'source' || key === 'diff') internalViewMode.value = key
}

const EMPTY_COMPARE_RESULT: CompareResult = {
  fragments: [],
  summary: { additions: 0, deletions: 0, unchanged: 0 },
}
const compareResult = ref<CompareResult>(EMPTY_COMPARE_RESULT)
const diffFallback = ref(false)
let diffClient: ReturnType<typeof createMarkdownOutputClient> | undefined
let diffGeneration = 0
onBeforeUnmount(() => { diffGeneration++; diffClient?.dispose() })

// 推理折叠面板状态
const reasoningExpandedNames = ref<string[]>([])

const isActionEnabled = (action: ActionName) => props.enabledActions.includes(action)

const hasToolbar = computed(() =>
  ['diff', 'copy', 'fullscreen', 'edit'].some(action => isActionEnabled(action as ActionName))
)

// 计算属性
const displayContent = computed(() => (props.content || '').trim())
const liveDocument = computed(() => { void props.outputRecord?.status; return getOutputDocument(props.outputRecord) })
const documentPhase = ref<OutputPhase>()
const isStreaming = computed(() => props.streaming || documentPhase.value === 'streaming')
const documentHasContent = ref(false)
const documentHasReasoning = ref(false)
let unsubscribeDocument: (() => void) | undefined
watch(liveDocument, document => {
  unsubscribeDocument?.()
  const refresh = () => {
    documentPhase.value = document?.phase ?? props.outputRecord?.status
    documentHasContent.value = Boolean(document?.size('result'))
    documentHasReasoning.value = Boolean(document?.size('reasoning'))
  }
  refresh()
  unsubscribeDocument = document?.subscribe(refresh)
}, { immediate: true })
watch(() => props.outputRecord?.status, () => { documentPhase.value = liveDocument.value?.phase ?? props.outputRecord?.status })
onBeforeUnmount(() => unsubscribeDocument?.())
const readCurrentContent = () => liveDocument.value?.isLive ? liveDocument.value.read('result') : props.content ?? ''
const displayReasoning = computed(() => (props.reasoning || '').trim())
const htmlCandidate = computed(() => extractHtmlCandidate(props.content || ''))
const allowHtmlPreviews = computed(() => !isStreaming.value && !props.loading &&
  (!documentPhase.value || documentPhase.value === 'complete'))

const normalizedTokenUsage = computed(() => sanitizeTokenUsage(props.tokenUsage))

const tokenUsageDetailItems = computed(() => {
  const usage = normalizedTokenUsage.value
  if (!usage) return []

  const items: Array<{ key: string; label: string; value: string }> = []
  const formatCount = (value: number) => value.toLocaleString()

  if (usage.inputTokens !== null) {
    items.push({ key: 'input', label: t('test.tokenUsage.input'), value: formatCount(usage.inputTokens) })
  }

  const onlyCachedReported =
    usage.inputTokens === null && usage.outputTokens === null && usage.totalTokens === null
  if (usage.cachedInputTokens !== null && (usage.cachedInputTokens > 0 || onlyCachedReported)) {
    items.push({ key: 'cached', label: t('test.tokenUsage.cached'), value: formatCount(usage.cachedInputTokens) })
  }

  if (usage.outputTokens !== null) {
    items.push({ key: 'output', label: t('test.tokenUsage.output'), value: formatCount(usage.outputTokens) })
  }

  if (usage.totalTokens !== null) {
    items.push({ key: 'total', label: t('test.tokenUsage.total'), value: formatCount(usage.totalTokens) })
  }

  return items
})

const tokenUsageSummary = computed(() => {
  const usage = normalizedTokenUsage.value
  if (!usage) return ''

  const formatCount = (value: number) => value.toLocaleString()
  const displayTotal = resolveDisplayTotalTokens(usage)
  if (displayTotal !== null) {
    return t('test.tokenUsage.summary', { count: formatCount(displayTotal) })
  }

  if (usage.inputTokens !== null) {
    return `${t('test.tokenUsage.input')}: ${formatCount(usage.inputTokens)}`
  }
  if (usage.outputTokens !== null) {
    return `${t('test.tokenUsage.output')}: ${formatCount(usage.outputTokens)}`
  }
  if (usage.cachedInputTokens !== null) {
    return `${t('test.tokenUsage.cached')}: ${formatCount(usage.cachedInputTokens)}`
  }
  return ''
})

const showTokenUsageFooter = computed(() =>
  props.showTokenUsage !== false &&
  !isStreaming.value &&
  !props.loading &&
  (!documentPhase.value || documentPhase.value === 'complete') &&
  Boolean(tokenUsageSummary.value)
)

const tokenUsageAriaLabel = computed(() =>
  tokenUsageDetailItems.value.map((item) => `${item.label}: ${item.value}`).join(', ') || tokenUsageSummary.value
)
const copyActionWorkspacePath = computed(() => routerInstance.currentRoute.value.path || '/')
const activeCopyActionId = ref<CopyOpenActionId>(
  readCopyOpenActionFromSession(copyActionWorkspacePath.value),
)

const renderContentType = computed<'markdown' | 'xml' | 'source'>(() => {
  if (!displayContent.value) return 'markdown'

  // Avoid format jumps while text is still being streamed.
  if (isStreaming.value) return 'markdown'
  if (!htmlCandidate.value && /^(?:<|```xml\b)/iu.test(displayContent.value) && !fitsXmlRenderBudget(displayContent.value)) return 'source'

  return !htmlCandidate.value && isValidXmlContent(displayContent.value) ? 'xml' : 'markdown'
})

const hasContent = computed(() => (isStreaming.value && documentHasContent.value) || !!displayContent.value)
const hasReasoning = computed(() => (isStreaming.value && documentHasReasoning.value) || !!displayReasoning.value)

const isReasoningStreaming = computed(() => {
  return isStreaming.value && hasReasoning.value && !hasContent.value
})

const shouldShowReasoning = computed(() => {
  if (!isActionEnabled('reasoning')) return false
  if (props.reasoningMode === 'hide') return false
  if (props.reasoningMode === 'show') return true
  return hasReasoning.value
})

const getCopyActionPlatformLabel = (actionId: CopyOpenActionId): string => {
  const platform = getCopyOpenAction(actionId).platform
  return platform ? t(`copyOpen.platforms.${actionId}`) : ''
}

const activeCopyActionIcon = computed(() => copyOpenActionIconMap[activeCopyActionId.value])

const activeCopyActionTitle = computed(() => {
  if (activeCopyActionId.value === DEFAULT_COPY_OPEN_ACTION_ID) {
    return t('common.copy')
  }

  return t('copyOpen.copyAndOpen', {
    platform: getCopyActionPlatformLabel(activeCopyActionId.value),
  })
})

const copyActionOptions = computed<DropdownOption[]>(() =>
  COPY_OPEN_ACTIONS.map((action) => ({
    key: action.id,
    label: action.id === 'copy'
      ? t('copyOpen.copyOnly')
      : t('copyOpen.copyAndOpen', { platform: getCopyActionPlatformLabel(action.id) }),
    icon: () => h(NIcon, null, { default: () => h(copyOpenActionIconMap[action.id]) }),
  })),
)

// 推理展开/折叠状态的计算属性
const isReasoningExpanded = computed({
  get: () => reasoningExpandedNames.value.includes('reasoning'),
  set: (expanded: boolean) => {
    if (expanded) {
      reasoningExpandedNames.value = ['reasoning']
    } else {
      reasoningExpandedNames.value = []
    }
    emit('reasoning-toggle', expanded)
  }
})

// 处理原文模式输入
const handleSourceInput = (value: string) => {
  emit('update:content', value)
}

const copyDisplayText = async (
  textToCopy: string,
  emitType: 'content' | 'reasoning' | 'all',
): Promise<boolean> => {
  if (!textToCopy) return false

  try {
    await copyText(textToCopy)
    emit('copy', textToCopy, emitType)
    return true
  } catch (error) {
    console.error('[OutputDisplayCore] Failed to copy content:', error)
    message.error(t('common.copyFailed'))
    return false
  }
}

const handlePrimaryCopyAction = async () => {
  const textToCopy = readCurrentContent().trim()
  const copied = await copyDisplayText(textToCopy, 'content')
  if (!copied || activeCopyActionId.value === DEFAULT_COPY_OPEN_ACTION_ID) return

  const url = buildCopyOpenActionUrl(activeCopyActionId.value)
  if (!url) return

  try {
    const opened = await openExternalUrl(url, { logPrefix: 'OutputDisplayCore' })
    if (!opened) {
      message.error(t('copyOpen.openFailed'))
    }
  } catch (error) {
    console.error('[OutputDisplayCore] Failed to open external AI platform:', error)
    message.error(t('copyOpen.openFailed'))
  }
}

const handleCopyActionSelect = async (key: string | number) => {
  const selected = COPY_OPEN_ACTIONS.find((action) => action.id === key)
  if (!selected) return

  activeCopyActionId.value = selected.id
  writeCopyOpenActionToSession(copyActionWorkspacePath.value, selected.id)
  await handlePrimaryCopyAction()
}

const compactActionOptions = computed<DropdownOption[]>(() => [
  ...(isActionEnabled('favorite') ? [{ key: 'favorite', label: t('favorites.dialog.saveTitle'), disabled: !hasContent.value }] : []),
  ...(isActionEnabled('copy') ? copyActionOptions.value : []),
])
const handleCompactAction = (key: string | number) => {
  if (key === 'favorite') handleFavorite()
  else void handleCopyActionSelect(key)
}

// 全屏功能
const handleFullscreen = () => {
  emit('fullscreen')
}

const scrollReasoningToBottom = () => {
  if (reasoningContentRef.value) {
    nextTick(() => {
      if (reasoningContentRef.value) {
        reasoningContentRef.value.scrollTo({
          top: 999999, // 滚动到底部
          behavior: 'smooth'
        })
      }
    })
  }
}

// 对比功能
const updateCompareResult = () => {
  const generation = ++diffGeneration
  diffClient?.cancel()
  if (isStreaming.value || internalViewMode.value !== 'diff' || !props.originalContent || !props.content) {
    diffClient?.dispose()
    diffClient = undefined
    compareResult.value = EMPTY_COMPARE_RESULT
    return
  }
  diffFallback.value = true
  diffClient ??= createMarkdownOutputClient()
  diffClient.requestDiff(props.originalContent, props.content, output => {
    if (generation !== diffGeneration) return
    diffFallback.value = output.kind !== 'diff'
    compareResult.value = output.kind === 'diff' ? output.result : EMPTY_COMPARE_RESULT
  })
}

// 智能自动切换逻辑
const previousViewMode = ref<'render' | 'source' | 'diff' | null>(null)

watch(() => isStreaming.value, (isStreaming, wasStreaming) => {
  if (isStreaming && !wasStreaming) {
    // 新任务开始，重置用户记忆
    userHasManuallyToggledReasoning.value = false
  } else if (!isStreaming && wasStreaming) {
    // 任务结束，如果用户未干预且思考区域仍然展开，自动折叠
    if (!userHasManuallyToggledReasoning.value && isReasoningExpanded.value) {
      isReasoningExpanded.value = false
    }
  }

  if (isStreaming) {
    // 记住当前模式，并强制切换到原文模式
    if (internalViewMode.value !== 'source') {
      previousViewMode.value = internalViewMode.value
      internalViewMode.value = 'source'
    }
  } else {
    // 流式结束后，恢复之前的模式
    if (previousViewMode.value) {
      internalViewMode.value = previousViewMode.value
      previousViewMode.value = null
    }
  }
}, { immediate: true })

watch(internalViewMode, updateCompareResult, { immediate: true })
watch(internalViewMode, view => emit('view-change', view === 'diff' ? 'diff' : 'base'), { immediate: true })
watch(() => [props.content, props.originalContent], () => {
  if (internalViewMode.value === 'diff') {
    updateCompareResult()
  }
})

watch(() => props.reasoning, (newReasoning, oldReasoning) => {
  // 当推理内容从无到有，且用户未手动干预时，自动展开
  if (isStreaming.value && !hasContent.value && newReasoning && !oldReasoning && !userHasManuallyToggledReasoning.value) {
    isReasoningExpanded.value = true
  }
  
  // 如果思考过程已展开且有新内容，滚动到底部
  if (isReasoningExpanded.value && newReasoning) {
    scrollReasoningToBottom()
  }
}, { flush: 'post' })
watch(documentHasReasoning, value => {
  if (value && !documentHasContent.value && !userHasManuallyToggledReasoning.value) isReasoningExpanded.value = true
})
watch(documentHasContent, value => {
  if (value && !userHasManuallyToggledReasoning.value) isReasoningExpanded.value = false
})

watch(() => props.content, (newContent, oldContent) => {
  // 当主要内容开始流式输出时，如果用户未干预，自动折叠思考过程
  const mainContentJustStarted = newContent && !oldContent
  if (isStreaming.value && mainContentJustStarted && !userHasManuallyToggledReasoning.value) {
    isReasoningExpanded.value = false
  }
})

watch(copyActionWorkspacePath, (workspacePath) => {
  activeCopyActionId.value = readCopyOpenActionFromSession(workspacePath)
})

// 监听推理折叠状态变化
watch(reasoningExpandedNames, (newNames) => {
  const expanded = newNames.includes('reasoning')
  if (expanded !== isReasoningExpanded.value) {
    userHasManuallyToggledReasoning.value = true
  }
})

// 暴露方法给父组件
const resetReasoningState = (initialState: boolean) => {
  isReasoningExpanded.value = initialState
  userHasManuallyToggledReasoning.value = false
}

const forceExitEditing = () => {
  // In Pro/Image (variable-enabled) workspaces, keep source view as the default
  // to preserve variable highlighting instead of flipping back to Markdown.
  if (shouldEnableVariables.value) return

  internalViewMode.value = 'render'
}

const forceRefreshContent = () => {
  // V2版本中这个方法不再需要，但保留以确保向后兼容
}

// 收藏相关方法 - 触发保存对话框而不是直接保存
const handleFavorite = () => {
  if (!props.content) {
    message.warning(t('toast.error.noContentToSave'));
    return;
  }

  // 触发保存收藏事件,由父组件打开保存对话框
  emit('save-favorite', {
    content: props.content,
    originalContent: props.originalContent
  });
};

// 组件挂载时设置初始视图模式
onMounted(() => {
  // ⚠️ 不在此处初始化 functionMode
  // 原因：useFunctionMode 是全局单例，不应由单个组件控制初始化时机
  // - 如果 services 未就绪，初始化会失败但仍标记为已完成，导致永久卡在 'basic'
  // - 应该在应用级别统一初始化（如 App.vue）
  // - functionMode 有默认值 'basic'，可以正常工作

  // 如果是可编辑模式，默认显示原文
  if (props.mode === 'editable' && !props.fitContent && props.initialViewMode === 'render') {
    internalViewMode.value = 'source';
  }
});

// 监听 mode 变化，自动切换视图模式
watch(() => props.mode, (newMode) => {
  if (newMode === 'editable' && !props.fitContent && internalViewMode.value === 'render') {
    internalViewMode.value = 'source';
  } else if (newMode === 'readonly' && internalViewMode.value === 'source') {
    internalViewMode.value = 'render';
  }
});

defineExpose({ resetReasoningState, forceRefreshContent, forceExitEditing, getViewMode: () => internalViewMode.value })
</script>

<style scoped>
.output-display-core.n-card {
  box-shadow: none;
}

.output-display-stack {
  height: 100%;
  min-height: 0;
  overflow: hidden;
  gap: 0 !important;
}

.output-streaming-bar {
  margin: 0;
}

.output-stop-button {
  flex-shrink: 0;
  color: var(--ui-text-2);
}

.output-stop-button:hover,
.output-stop-button:focus-visible {
  color: var(--ui-error);
  background: var(--ui-error-soft);
}

.output-reasoning-section--streaming {
  border-bottom-color: var(--ui-accent-border);
}

.output-display-toolbar {
  flex: 0 0 auto;
  padding: 5px 10px;
  border-bottom: 1px solid var(--ui-divider);
}

.output-display-toolbar--narrow {
  padding: 4px 6px;
}

.output-display-toolbar--narrow .output-view-menu {
  padding: 0 5px;
  height: 24px;
  font-size: var(--ui-text-xs);
  flex-shrink: 0;
}

.output-display-toolbar--narrow .output-toolbar-actions > :deep(.n-button),
.output-display-toolbar--narrow .output-toolbar-actions :deep(.output-evaluation-entry > .n-button) {
  width: 24px;
  height: 24px;
  min-width: 24px;
  padding: 0;
}

.output-display-toolbar--narrow .output-copy-split-button {
  height: 24px;
}

.output-display-toolbar--narrow .output-copy-split-button :deep(.n-button.output-copy-split-primary) {
  height: 24px;
  width: 24px;
  min-width: 24px;
  padding: 0 4px;
}

.output-display-toolbar--narrow .output-copy-split-button :deep(.n-button.output-copy-split-menu) {
  height: 24px;
  width: 18px;
  min-width: 18px;
  padding: 0 2px;
}

.output-reasoning-section {
  background: var(--ui-surface-subtle);
  border-bottom: 1px solid var(--ui-divider);
  padding: 4px 10px;
}

.output-reasoning-collapse :deep(.n-collapse-item__header) {
  padding: 4px 2px;
  font-size: var(--ui-text-xs);
}

.output-reasoning-collapse :deep(.n-collapse-item__content-inner) {
  padding-top: 6px;
}

.output-reasoning-title {
  font-size: var(--ui-text-xs);
  font-weight: 600;
  color: var(--ui-text-2);
  letter-spacing: 0.01em;
}

.output-view-modes {
  display: inline-flex;
  flex-shrink: 0;
  align-items: center;
  gap: 2px;
  padding: 2px;
  background: var(--ui-surface-muted);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-md);
}

.output-view-modes :deep(.n-button) {
  border-radius: var(--ui-radius-sm);
  color: var(--ui-text-2);
}

.output-view-modes :deep(.n-button[aria-pressed="true"]) {
  background: var(--ui-surface);
  color: var(--ui-text-1);
  font-weight: 600;
  box-shadow: var(--ui-shadow-control);
}

.output-copy-menu-icon { display: none; }
.output-source-text {
  margin: 0;
  padding: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font: inherit;
  line-height: 1.7;
}
.output-source-input {
  flex: 1;
  width: 100%;
  height: 100%;
  min-width: 0;
  min-height: 0;
  box-sizing: border-box;
  padding: 12px;
  resize: none;
  overflow: auto;
  border: 1px solid var(--n-border-color, transparent);
  border-radius: 3px;
  background: var(--n-color, transparent);
  color: inherit;
  font: inherit;
  line-height: 1.7;
}

.output-toolbar-actions {
  flex-shrink: 0;
  max-width: 100%;
}

/* Desktop controls share a 28px row; compact layouts retain their touch targets. */
@media (min-width: 1024px) {
  .output-view-modes :deep(.n-button) {
    height: 24px;
    padding: 0 8px;
    font-size: var(--ui-text-xs);
  }

  .output-toolbar-actions > :deep(.n-button) {
    width: 28px;
    height: 28px;
    padding: 0;
    border-radius: var(--ui-radius-sm);
  }
}

.output-display-toolbar :deep(.n-button:focus-visible) {
  outline: 2px solid var(--ui-accent);
  outline-offset: 2px;
}

.output-copy-split-button {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  height: 28px;
  overflow: visible;
  color: inherit;
  border: 0;
  border-radius: var(--ui-radius-sm);
}

.output-copy-split-button.is-disabled {
  opacity: 0.5;
}

.output-copy-split-button :deep(.n-button.output-copy-split-primary),
.output-copy-split-button :deep(.n-button.output-copy-split-menu) {
  height: 28px;
  border-radius: var(--ui-radius-xs);
}

.output-copy-split-button :deep(.n-button.output-copy-split-primary) {
  min-width: 28px;
  width: 28px;
  padding: 0 6px;
}

.output-copy-split-button :deep(.n-button.output-copy-split-menu) {
  position: relative;
  min-width: 24px;
  width: 24px;
  padding: 0 4px;
}

.output-copy-split-button :deep(.n-button.output-copy-split-menu)::before {
  content: '';
  position: absolute;
  left: 0;
  top: 6px;
  bottom: 6px;
  width: 1px;
  background: var(--ui-border-strong);
}

.output-display-token-footer {
  flex: 0 0 auto;
  display: flex;
  justify-content: flex-end;
  align-items: center;
  padding: 2px 10px 4px;
  line-height: 1.2;
}

.output-token-usage-pill {
  font-size: 11px;
  font-variant-numeric: tabular-nums;
  color: var(--ui-text-2);
  opacity: 0.72;
  cursor: default;
  user-select: none;
  white-space: nowrap;
  transition: opacity 0.15s ease;
}

.output-token-usage-pill:hover,
.output-token-usage-pill:focus-visible {
  opacity: 1;
  outline: none;
}

.output-token-usage-tooltip {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 116px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.output-token-usage-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}

.output-token-usage-label {
  opacity: 0.8;
}

.output-token-usage-value {
  font-weight: 500;
}
</style>
