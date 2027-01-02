<template>
  <div
    class="arena-workspace"
    :class="{ 'arena-workspace--drag-over': benchmarkTransfer.dragOver.value }"
    :style="{ '--arena-column-count': columnCount }"
    data-testid="arena-workspace"
    @dragenter="benchmarkTransfer.handleDragEnter"
    @dragover="benchmarkTransfer.handleDragOver"
    @dragleave="benchmarkTransfer.handleDragLeave"
    @drop="benchmarkTransfer.handleDrop"
  >
    <div v-if="benchmarkTransfer.dragOver.value" class="arena-drop-overlay" aria-live="polite">
      <div class="arena-drop-overlay__card">{{ t('arena.import.dropHint') }}</div>
    </div>

    <NAlert v-if="session.saveError" type="error">{{ t('arena.saveFailed') + ': ' + translateError(session.saveError) }}</NAlert>

    <NCard size="small" class="arena-input">
      <TestInputSection v-model="session.state.prompt" :label="t('arena.prompt')" :show-header="false" :placeholder="t('arena.promptPlaceholder')" :min-rows="isCompact ? 3 : 2" :max-rows="4" test-id="arena-prompt">
        <template #footer="{ openFullscreen }">
          <TestWorkspaceToolbar class="arena-toolbar" embedded help-topic="arena" :running="session.running" :run-disabled="!canRunAll" run-test-id="arena-run-all" @run="perform(session.runAll)">
            <template #leading>
              <PromptGardenInspirationPopover mode="arena" :label="t('arena.benchmarks')" :has-prompt="!!session.state.prompt.trim()" :disabled="session.running || uploading" test-id="arena-garden" @apply="importGarden" @open-import="showGardenImport = true" />
              <NButton size="small" data-testid="arena-add" @click="addColumn"><template #icon><Plus :size="16" /></template>{{ t('arena.addColumn') }}</NButton>
              <NButton
                size="small"
                :secondary="blindMode.enabled.value"
                :type="blindMode.enabled.value ? 'warning' : 'default'"
                :aria-pressed="blindMode.enabled.value"
                data-testid="arena-blind-toggle"
                @click="blindMode.toggle(session.state.contestants)"
              >
                <template #icon><EyeOff v-if="blindMode.isMasked.value" :size="14" /><Eye v-else :size="14" /></template>
                {{ t('arena.blind.toggle') }}
              </NButton>
            </template>
            <template #actions>
              <NButton size="small" :loading="uploading" @click="fileInput?.click()"><template #icon><ImagePlus :size="16" /></template>{{ t('arena.addImages') }}</NButton>
              <NButton size="small" :loading="benchmarkTransfer.importing.value" :disabled="session.running || uploading" data-testid="arena-import-png" @click="benchmarkInput?.click()"><template #icon><Upload :size="15" /></template>{{ t('arena.import.button') }}</NButton>
              <NButton size="small" secondary data-testid="arena-export-open" @click="showExportDialog = true"><template #icon><Download :size="15" /></template>{{ t('arena.export.button') }}</NButton>
              <NButton quaternary size="small" :title="t('common.expand')" :aria-label="t('common.expand')" @click="openFullscreen"><template #icon><Maximize2 :size="16" /></template></NButton>
            </template>
          </TestWorkspaceToolbar>
        </template>
      </TestInputSection>

      <div v-if="blindMode.enabled.value" class="arena-blind-bar" data-testid="arena-blind-bar" role="status">
        <NText class="arena-blind-bar__hint">
          {{ blindMode.isMasked.value ? t('arena.blind.activeHint') : t('arena.blind.revealedHint') }}
        </NText>
        <div class="arena-blind-bar__actions">
          <NButton v-if="blindMode.isMasked.value" size="tiny" type="primary" secondary data-testid="arena-blind-reveal" @click="blindMode.reveal">
            {{ t('arena.blind.reveal') }}
          </NButton>
          <NButton size="tiny" secondary data-testid="arena-blind-reshuffle" @click="blindMode.reshuffle(session.state.contestants)">
            <template #icon><Shuffle :size="12" /></template>
            {{ t('arena.blind.reshuffle') }}
          </NButton>
          <NButton size="tiny" quaternary data-testid="arena-blind-exit" @click="blindMode.toggle(session.state.contestants)">
            {{ t('arena.blind.exit') }}
          </NButton>
        </div>
      </div>

      <input ref="fileInput" class="file-input" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple data-testid="arena-image-input" @change="upload" />
      <input ref="benchmarkInput" class="file-input" type="file" accept="image/png" data-testid="arena-benchmark-input" @change="importBenchmarkFile" />
      <AppPreviewImageGroup v-if="session.state.images.length"><div class="input-images">
        <div v-for="(image, i) in session.state.images" :key="image.id + '-' + i" class="input-image">
          <ArenaImage :asset-id="image.id" :label="t('arena.inputImage') + ' ' + (i + 1)" :width="56" />
          <div class="image-actions">
            <NButton size="tiny" quaternary circle :disabled="i === 0" :aria-label="t('workspace.moveImageEarlier', { index: i + 1 })" :title="t('workspace.moveImageEarlier', { index: i + 1 })" @click="moveImage(i)"><template #icon><ArrowLeft :size="14" /></template></NButton>
            <NButton size="tiny" quaternary circle :aria-label="t('test.image.remove')" :title="t('test.image.remove')" @click="session.state.images.splice(i, 1)"><template #icon><X :size="14" /></template></NButton>
          </div>
        </div>
      </div></AppPreviewImageGroup>
    </NCard>

    <section class="arena-comparison" :aria-label="t('arena.columns')">
      <QuickModelSetupCard
        v-if="showQuickModelSetup"
        :compact="isCompact"
        :docked="!isCompact"
        @configured="handleQuickModelConfigured"
        @open-model-manager="openModelManager('text')"
      />
      <div class="arena-scrollbar-shell">
      <NScrollbar
        ref="columnsScrollbar"
        class="arena-scrollbar"
        container-class="arena-scroll-container"
        content-class="arena-scroll-content"
        content-style="width: 100%;"
        x-scrollable
        trigger="none"
        :theme-overrides="{ height: 'var(--ui-space-2)' }"
      >
      <div ref="deck" class="arena-deck" :class="{ 'arena-deck--compact': compactColumns }" data-testid="arena-deck" :aria-label="t('arena.columns')" tabindex="0">
        <article v-for="(c, index) in displayContestants" :key="c.id" class="arena-column" :data-column-id="c.id" :data-testid="'arena-column-' + c.id">
          <NCard size="small" class="arena-result-card arena-column-card">
            <div class="arena-column-header ui-column-header">
              <div class="model-controls">
                <span class="ui-index-badge">{{ blindMode.enabled.value ? blindMode.letterAt(index) : index + 1 }}</span>
                <div v-if="blindMode.isMasked.value" class="arena-blind-label" data-testid="arena-blind-label">
                  {{ t('arena.blind.modelLabel', { letter: blindMode.letterAt(index) }) }}
                </div>
                <TextModelSelector v-else :model-value="models.selection(c)" :options="models.textOptions.value" :additional-groups="[...models.imageGroups(imageCatalog), ...(models.videoGroups?.() || [])]" :disabled="session.busy(c.id)" :placeholder="t('model.select.placeholder')" :aria-label="t('model.select.placeholder')" show-model-types size="small" @update:model-value="models.select(c, $event)" @update:show="show => { if (show) void loadImages() }" @config="id => configure(c, id)">
                  <template v-if="c.kind === 'video' && videoParameterConfig(c)" #selection-detail>
                    <ArenaVideoParamsControl presentation="summary" :config="videoParameterConfig(c)!" :image-count="session.state.images.length" :model-value="c.paramOverrides || {}" />
                  </template>
                  <template v-else-if="parameterConfig(c)" #selection-detail>
                    <ModelParameterControls presentation="summary" :mode="c.kind as 'text' | 'image'" :model-key="models.selection(c)" :provider-id="parameterConfig(c)!.providerId || ''"
                      :definitions="parameterDefinitions(c)" :inherited="inheritedParameters(c)" :model-value="c.paramOverrides || {}" />
                  </template>
                  <template v-if="c.kind === 'video' && videoParameterConfig(c)" #parameters>
                    <ArenaVideoParamsControl :config="videoParameterConfig(c)!" :image-count="session.state.images.length" :model-value="c.paramOverrides || {}" :disabled="session.busy(c.id)"
                      @update:model-value="c.paramOverrides = $event" />
                  </template>
                  <template v-else-if="parameterConfig(c)" #parameters>
                    <ModelParameterControls :mode="c.kind as 'text' | 'image'" :model-key="models.selection(c)" :provider-id="parameterConfig(c)!.providerId || ''"
                      :definitions="parameterDefinitions(c)" :inherited="inheritedParameters(c)" :model-value="c.paramOverrides || {}" :disabled="session.busy(c.id)"
                      @update:model-value="c.paramOverrides = $event" />
                  </template>
                </TextModelSelector>
                <NButton class="column-run" size="small" secondary :disabled="!canRun(c)" :loading="session.busy(c.id)" :aria-label="t('test.layout.runThisColumn')" :title="t('test.layout.runThisColumn')" :data-testid="'arena-run-' + c.id" @click="perform(() => session.run(c.id))"><template v-if="!compactColumns" #icon><Play :size="13" /></template>{{ t('test.title') }}</NButton>
                <NButton class="column-delete" size="small" quaternary circle :disabled="blindMode.isMasked.value || session.state.contestants.length <= 1 || session.busy(c.id)" :aria-label="t('arena.deleteColumn')" :title="t('arena.deleteColumn')" :data-testid="'arena-delete-' + c.id" @click="removeColumn(c.id)"><template #icon><Trash2 :size="16" /></template></NButton>
              </div>
              <NText v-if="!blindMode.isMasked.value && c.modelId && !models.compatible(c)" class="model-warning" type="warning">{{ t('arena.incompatible') }}</NText>
            </div>
            <div class="arena-result-body">
              <p v-if="session.state.results[c.id]?.error" role="alert" class="compact-test-error">{{ translateError(session.state.results[c.id].error!) }}</p>
              <ArenaVideoResult
                v-if="c.kind === 'video'"
                :result="session.state.results[c.id]"
                :display-label="columnVideoLabel(c, index)"
                :busy="session.busy(c.id)"
                @stop="session.stop(c.id)"
                @refresh="perform(() => session.refreshVideoResult(c.id))"
              />
              <template v-else>
                <AppPreviewImageGroup v-if="session.state.results[c.id]?.images.length"><div class="result-images"><div v-for="(image, i) in session.state.results[c.id].images" :key="image.id + '-' + i" class="result-image-item"><ArenaImage :asset-id="image.id" :label="columnImageLabel(c, index, i)" :width="280" /><div class="result-image-actions"><MediaHandoffMenu :source="{ assetId: image.id, name: columnImageFilename(c, index, i) }" size="tiny" :icon-only="compactColumns" :disabled="session.busy(c.id)" :test-id="`media-handoff-arena-${c.id}-${i}`" /></div></div></div></AppPreviewImageGroup>
                <OutputDisplay v-if="!session.state.results[c.id]?.images.length || session.state.results[c.id]?.output.result || session.state.results[c.id]?.output.reasoning" :content="session.state.results[c.id]?.output.result || ''" :reasoning="session.state.results[c.id]?.output.reasoning" :show-toolbar="showResultToolbar(c.id)" :show-token-usage="false" :output-record="session.state.results[c.id]?.output" :token-usage="session.state.results[c.id]?.output.tokenUsage" :placeholder="t('test.emptyHint.arena')" :loading="session.busy(c.id)" :enable-stop="session.cancellable(c.id)" mode="readonly" reasoning-mode="auto" :enable-edit="false" :enable-favorite="false" :enable-diff="false" :streaming="session.state.results[c.id]?.status === 'running' && c.kind === 'text'" height="100%" />
              </template>
            </div>
            <ArenaResultMetrics :result="session.state.results[c.id]" />
          </NCard>
        </article>
      </div>
      </NScrollbar>
      </div>
    </section>

    <PromptGardenImportDialog v-model:show="showGardenImport" @confirm="importGarden" />
    <ArenaExportDialog
      v-model:show="showExportDialog"
      :state="session.state"
      :contestants="displayContestants"
      :default-anonymous="blindMode.isMasked.value"
      :resolve-display-name="resolveExportDisplayName"
      :resolve-provider-name="resolveExportProviderName"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, inject, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useElementSize } from '@vueuse/core'
import { useI18n } from 'vue-i18n'
import { routerKey } from 'vue-router'
import { ArrowLeft, Download, Eye, EyeOff, ImagePlus, Maximize2, Play, Plus, Shuffle, Trash2, Upload, X } from '@lucide/vue'
import { NAlert, NButton, NCard, NScrollbar, NText, type ScrollbarInst } from 'naive-ui'
import { getDefaultVideoAdapterRegistry, resolveTextModelParameterDefinitions, resolveVideoModelSpec, type ArenaContestant, type ImageModel, type ImageModelConfig, type TextModelConfig, type VideoModelSummary } from '@prompt-optimizer/core'
import { getPiniaServices } from '../../plugins/pinia'
import { useArenaSession } from '../../stores/session/useArenaSession'
import { isVideoExtension } from '../../stores/session/useVideoCreateSession'
import { useImageInputPreparation } from '../../composables/image/useImageInputPreparation'
import { useArenaModels } from './useArenaModels'
import { useArenaBlindMode } from './useArenaBlindMode'
import { useArenaBenchmarkTransfer } from './useArenaBenchmarkTransfer'
import ArenaImage from './ArenaImage.vue'
import ArenaResultMetrics from './ArenaResultMetrics.vue'
import ArenaExportDialog from './ArenaExportDialog.vue'
import ArenaVideoParamsControl from './ArenaVideoParamsControl.vue'
import ArenaVideoResult from './ArenaVideoResult.vue'
import TextModelSelector from '../TextModelSelector.vue'
import ModelParameterControls from '../ModelParameterControls.vue'
import OutputDisplay from '../OutputDisplay.vue'
import TestInputSection from '../TestInputSection.vue'
import TestWorkspaceToolbar from '../TestWorkspaceToolbar.vue'
import AppPreviewImageGroup from '../media/AppPreviewImageGroup.vue'
import MediaHandoffMenu from '../media/MediaHandoffMenu.vue'
import PromptGardenInspirationPopover from '../common/PromptGardenInspirationPopover.vue'
import PromptGardenImportDialog from '../common/PromptGardenImportDialog.vue'
import QuickModelSetupCard from '../common/QuickModelSetupCard.vue'
import type { PromptGardenImportRequest } from '../../utils/prompt-garden-import'
import { useToast } from '../../composables/ui/useToast'
import { useWorkspaceLayout } from '../../composables/ui/useWorkspaceLayout'
import { quickModelSetupDismissed } from '../../composables/model/useQuickModelSetupState'

const session = useArenaSession()
const models = useArenaModels()
const blindMode = useArenaBlindMode()
const parameterConfig = (c: ArenaContestant): TextModelConfig | ImageModelConfig | undefined => {
  if (c.kind === 'video') return undefined
  return session.resolveConfig({ ...c, paramOverrides: undefined }) as TextModelConfig | ImageModelConfig | undefined
}
const videoParameterConfig = (c: ArenaContestant): VideoModelSummary | undefined =>
  c.kind === 'video' ? (session.resolveConfig({ ...c, paramOverrides: undefined }) as VideoModelSummary | undefined) : undefined
const parameterDefinitions = (c: ArenaContestant) => {
  const config = parameterConfig(c)
  if (!config) return []
  if (!('modelMeta' in config)) return config.model.parameterDefinitions
  const registry = getPiniaServices()?.textAdapterRegistry
  return registry ? resolveTextModelParameterDefinitions({ providerId: config.providerMeta.id,
    modelId: c.modelId, connectionConfig: config.connectionConfig || {}, savedDefinitions: config.modelMeta.parameterDefinitions,
    registry }) : config.modelMeta.parameterDefinitions
}
const inheritedParameters = (c: ArenaContestant) => {
  const config = parameterConfig(c)
  return config ? { ...('modelMeta' in config ? config.modelMeta.defaultParameterValues : config.model.defaultParameterValues), ...config.paramOverrides } : {}
}

const { t } = useI18n()
const toast = useToast()
const { isCompact } = useWorkspaceLayout()
const configsLoaded = ref(false)
const showExportDialog = ref(false)
const displayContestants = computed(() => blindMode.orderedContestants(session.state.contestants))
const columnImageLabel = (c: ArenaContestant, displayIndex: number, imageIndex: number) =>
  blindMode.isMasked.value
    ? `${t('arena.blind.modelLabel', { letter: blindMode.letterAt(displayIndex) })} ${imageIndex + 1}`
    : `${c.modelId} ${imageIndex + 1}`
const columnImageFilename = (c: ArenaContestant, displayIndex: number, imageIndex: number) =>
  blindMode.isMasked.value
    ? `model-${blindMode.letterAt(displayIndex).toLowerCase()}-${imageIndex + 1}.png`
    : `${c.modelId}-${imageIndex + 1}.png`
const columnVideoLabel = (c: ArenaContestant, displayIndex: number) =>
  blindMode.isMasked.value
    ? t('arena.blind.modelLabel', { letter: blindMode.letterAt(displayIndex) })
    : (resolveExportDisplayName(c) || c.modelId)
const resolveExportDisplayName = (c: ArenaContestant) => {
  const config = session.resolveConfig(c)
  if (config) {
    if ('modelMeta' in config) return config.modelMeta.name || config.modelMeta.id
    if ('model' in config) return config.model.name || config.model.id
    return resolveVideoModelSpec(config.providerId, config.modelId)?.name || config.modelId
  }
  return c.modelId || c.configKey
}
const resolveExportProviderName = (c: ArenaContestant) => {
  const config = session.resolveConfig(c)
  if (config) {
    if ('providerMeta' in config) return config.providerMeta.name
    if ('provider' in config) return config.provider.name
    return getDefaultVideoAdapterRegistry().getProvider(config.providerId)?.name || config.providerId
  }
  return ''
}
const hasArenaOutput = computed(() =>
  session.state.contestants.some((c) => {
    const result = session.state.results[c.id]
    return Boolean(
      session.busy(c.id) ||
        result?.output.result?.trim() ||
        result?.output.reasoning?.trim() ||
        result?.images.length ||
        result?.video ||
        result?.error,
    )
  }),
)
const showQuickModelSetup = computed(
  () =>
    configsLoaded.value &&
    models.textOptions.value.length === 0 &&
    session.configurations.image.length === 0 &&
    (session.configurations.video?.length ?? 0) === 0 &&
    !quickModelSetupDismissed.value &&
    !session.running &&
    !hasArenaOutput.value,
)
const router = inject(routerKey, null)
const showGardenImport = ref(false)
const importGarden = (request: PromptGardenImportRequest) => {
  if (!router || session.running || uploading.value) return
  void router.push({ path: '/arena', query: { importCode: request.importCode, subModeKey: 'arena', ...(request.exampleId ? { exampleId: request.exampleId } : {}) } })
}
const openModelManager = inject<(kind: 'text' | 'image' | 'video', id?: string) => void | Promise<void>>('openModelManager', () => {})
const uploading = ref(false)
const deck = ref<HTMLElement>()
const { width: deckWidth } = useElementSize(deck)
const columnCount = computed(() => session.state.contestants.length)
const compactColumns = computed(() => deckWidth.value > 0 && (deckWidth.value - 12 * (columnCount.value - 1)) / columnCount.value < 320)
const columnsScrollbar = ref<ScrollbarInst>()
const fileInput = ref<HTMLInputElement>()
const benchmarkInput = ref<HTMLInputElement>()
const imageCatalog = ref<Record<string, ImageModel[]>>({})
const { prepareInputRefs } = useImageInputPreparation()
const translateError = (message: string) => message.startsWith('arena.') || message.startsWith('video.') ? t(message) : message
const perform = async (fn: () => unknown) => { try { await fn() } catch (e) { toast.error(translateError(e instanceof Error ? e.message : String(e))) } }
const benchmarkTransfer = useArenaBenchmarkTransfer({
  replaceInput: (prompt, images) => session.replaceInput(prompt, images),
  onSuccess: () => {
    toast.success(t('arena.import.success'))
  },
  onError: (msg) => toast.error(translateError(msg)),
  onFallbackImages: async (files) => {
    uploading.value = true
    await perform(async () => { const images = await prepareInputRefs(files); if (images) await session.addImages(images) })
    uploading.value = false
  },
})
const importBenchmarkFile = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (file) await benchmarkTransfer.importPngFile(file)
  input.value = ''
}
const showResultToolbar = (id: string) => {
  const result = session.state.results[id]
  return Boolean(session.busy(id) || result?.output.result || result?.output.reasoning || result?.images.length || result?.error)
}
const canRun = (c: ArenaContestant) => !uploading.value && !session.busy(c.id) && !!session.state.prompt.trim() && models.compatible(c)
const canRunAll = computed(() => !session.running && session.state.contestants.every(canRun))
const configure = (c: ArenaContestant, id?: string) => {
  if (id?.startsWith('image:')) return openModelManager('image', id.slice(6))
  if (id?.startsWith('video:')) return !isVideoExtension() ? openModelManager('video', id.slice(6)) : undefined
  if (c.kind === 'video' && isVideoExtension()) return undefined
  return openModelManager(c.kind, c.configKey || undefined)
}
const focusColumn = (id: string) => deck.value?.querySelector<HTMLElement>(`[data-column-id="${id}"] .text-model-selector`)?.focus({ preventScroll: true })
const addColumn = async () => {
  const id = session.addContestant()
  await nextTick()
  const container = deck.value?.closest<HTMLElement>('.arena-scroll-container')
  const column = deck.value?.querySelector<HTMLElement>(`[data-column-id="${id}"]`)
  if (!container || !column) return
  columnsScrollbar.value?.scrollTo({ left: column.getBoundingClientRect().right - container.getBoundingClientRect().right + container.scrollLeft,
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  focusColumn(id)
}
const removeColumn = async (id: string) => {
  const index = session.state.contestants.findIndex(c => c.id === id)
  session.removeContestant(id)
  await nextTick()
  const next = session.state.contestants[Math.min(index, session.state.contestants.length - 1)]
  if (next) focusColumn(next.id)
}
const moveImage = (i: number) => { const images = session.state.images; [images[i - 1], images[i]] = [images[i], images[i - 1]] }
const upload = async (event: Event) => {
  const input = event.target as HTMLInputElement
  uploading.value = true
  await perform(async () => { const images = await prepareInputRefs(Array.from(input.files || [])); if (images) await session.addImages(images) })
  uploading.value = false; input.value = ''
}
let imageLoadVersion = 0
const loadImages = async () => {
  const version = ++imageLoadVersion
  await perform(async () => {
    const entries = await Promise.all(session.configurations.image.map(async config => [config.id, await models.loadImages(config)] as const))
    if (version === imageLoadVersion) imageCatalog.value = Object.fromEntries(entries)
  })
}
const refresh = async () => {
  imageLoadVersion++
  imageCatalog.value = {}
  try {
    await session.refreshConfigs()
    configsLoaded.value = true
  } catch (e) {
    toast.error(translateError(e instanceof Error ? e.message : String(e)))
  }
}
const handleQuickModelConfigured = async () => {
  await refresh()
  const preferred =
    models.textOptions.value.find((option) => option.value === 'deepseek') ??
    models.textOptions.value[0]
  if (preferred) {
    for (const contestant of session.state.contestants) {
      if (contestant.kind === 'text' && !contestant.configKey && !contestant.modelId) {
        models.select(contestant, preferred.value)
      }
    }
  }
  await nextTick()
  const textarea = document.querySelector<HTMLTextAreaElement>('[data-testid="arena-prompt"] textarea')
  textarea?.focus({ preventScroll: true })
}
onMounted(() => { void refresh(); window.addEventListener('basic-workspace-refresh-text-models', refresh); window.addEventListener('image-workspace-refresh-image-models', refresh); window.addEventListener('video-workspace-refresh-models', refresh) })
onUnmounted(() => { imageLoadVersion++; window.removeEventListener('basic-workspace-refresh-text-models', refresh); window.removeEventListener('image-workspace-refresh-image-models', refresh); window.removeEventListener('video-workspace-refresh-models', refresh) })

defineExpose({ isUpdateBusy: () => session.running || uploading.value || benchmarkTransfer.importing.value })
</script>

<style scoped>
.arena-workspace { position: relative; --arena-column-min-width: min(280px, 100%); --arena-control-padding: var(--ui-space-3); width: 100%; height: 100%; min-height: 0; min-width: 0; display: flex; flex: 1; flex-direction: column; gap: var(--ui-space-3); overflow: auto; }
.arena-workspace--drag-over { outline: 2px dashed var(--ui-accent); outline-offset: -4px; border-radius: var(--ui-radius-lg); }
.arena-drop-overlay { position: absolute; inset: 0; z-index: 40; display: flex; align-items: center; justify-content: center; background: color-mix(in srgb, var(--ui-surface) 84%, transparent); pointer-events: none; }
.arena-drop-overlay__card { padding: 14px 24px; border-radius: var(--ui-radius-lg); border: 1px solid var(--ui-accent); background: var(--ui-surface); color: var(--ui-text-1); font-weight: 600; }
.arena-input, .arena-toolbar { flex-shrink: 0; }
:is(.arena-input, .arena-result-card).n-card {
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-lg);
}
.arena-input > :deep(.n-card-content) { padding: var(--ui-space-3); }
.arena-blind-bar { margin-top: var(--ui-space-2); padding: 6px 10px; border-radius: var(--ui-radius-md); border: 1px solid color-mix(in srgb, var(--n-warning-color, #d97706) 35%, var(--ui-border)); background: color-mix(in srgb, var(--n-warning-color, #d97706) 8%, var(--ui-surface)); display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; }
.arena-blind-bar__hint { font-size: var(--ui-text-xs); }
.arena-blind-bar__actions { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 6px; }
.arena-blind-label { flex: 1; min-width: 0; font-weight: 600; font-size: var(--ui-text-sm); color: var(--ui-text-1); padding: 0 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.arena-column-header { display: block; padding: var(--ui-space-2) var(--arena-control-padding); }
.file-input { display: none; }
.input-images { display: flex; align-items: flex-start; gap: 8px; margin-top: 8px; overflow-x: auto; }
.input-image { flex-shrink: 0; }
.image-actions { display: flex; justify-content: space-between; }
.arena-comparison { display: flex; flex-direction: column; gap: var(--ui-space-3); flex: 1; min-height: 260px; min-width: 0; }
.arena-scrollbar-shell { display: flex; flex: 1; min-width: 0; min-height: 200px; }
.arena-comparison :deep(.arena-scrollbar) { flex: 1; min-width: 0; min-height: 0; height: 100%; }
.arena-comparison :deep(.arena-scroll-container) { overflow-y: hidden; }
.arena-comparison :deep(.arena-scroll-content) {
  box-sizing: border-box;
  height: 100%;
  min-width: calc(var(--arena-column-count) * var(--arena-column-min-width) + (var(--arena-column-count) - 1) * var(--ui-space-3));
  padding-bottom: 14px;
}
.arena-deck {
  display: grid;
  grid-template-columns: repeat(var(--arena-column-count), minmax(0, 1fr));
  align-items: stretch;
  gap: var(--ui-space-3);
  width: 100%;
  height: 100%;
  min-height: 0;
}
.arena-column { display: flex; flex-direction: column; min-width: 0; min-height: 0; }
.model-controls { display: flex; gap: 8px; align-items: center; min-width: 0; }
.model-controls > :deep(.model-selection) { flex: 1; min-width: 0; }
.model-controls > .n-button { flex-shrink: 0; }
.arena-deck--compact .model-controls { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; }
.arena-deck--compact .model-controls > :deep(.model-selection),
.arena-deck--compact .model-controls > .arena-blind-label { grid-column: 1 / -1; }
.arena-deck--compact .ui-index-badge { grid-column: 1; grid-row: 2; justify-self: start; }
.arena-deck--compact .column-run { grid-column: 2; grid-row: 2; justify-self: end; }
.arena-deck--compact .column-delete { grid-column: 3; grid-row: 2; }
.model-warning { display: block; margin-top: var(--ui-space-2); font-size: var(--ui-text-xs); line-height: 1.5; }
.arena-result-body { display: flex; flex: 1; flex-direction: column; min-height: 0; overflow: hidden; }
.arena-result-card { flex: 1; min-height: 0; overflow: hidden; }
.arena-result-card > :deep(.n-card-content) {
  display: flex;
  flex-direction: column;
  height: 100%;
  max-height: 100%;
  overflow: hidden;
  padding: 0;
}
.arena-result-card :deep(.compact-test-error) { flex-shrink: 0; }
.result-images { display: flex; flex-wrap: wrap; flex-shrink: 1; min-height: 0; max-height: 100%; box-sizing: border-box; gap: 8px; padding: 12px; overflow: auto; }
.result-image-item { display: flex; flex-direction: column; gap: 6px; min-width: 0; max-width: 100%; }
.result-image-actions { display: flex; justify-content: flex-end; }
.result-images :deep(.n-image) { min-width: 0; max-width: 100%; }
.result-images :deep(img) { max-width: 100%; }
@media (max-width: 760px) {
  .arena-workspace { --arena-column-min-width: calc((100% - var(--ui-space-3)) / 2); --arena-control-padding: var(--ui-space-2); box-sizing: border-box; padding: var(--ui-space-3); }
  .model-controls { gap: 4px; }
  .arena-toolbar :deep(.test-workspace-toolbar) { flex-wrap: wrap; }
  .arena-toolbar :deep(.test-global-actions) { flex-wrap: wrap; max-width: 100%; justify-content: flex-end; }
}
</style>
