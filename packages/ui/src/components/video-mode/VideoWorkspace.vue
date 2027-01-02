<template>
  <section class="video-workspace" :class="{ 'compact-two-region': isCompact }"
    data-testid="video-workspace" data-mode="video-create" :aria-label="t('video.title')">
    <WorkspaceSplitShell
      ref="splitShellRef"
      :compact="isCompact"
      :mobile-region="mobileRegion"
      :left-pct="state.mainSplitLeftPct"
      split-class="video-split"
      left-pane-class="video-pane"
      right-pane-class="video-pane"
      :divider-aria-label="t('workspace.regions')"
      @update:left-pct="state.mainSplitLeftPct = $event"
    >
      <template #left>
        <OptimizeWorkspaceLayout ref="optimizeLayoutRef" :compact="isCompact" @scroll="rememberOptimizeScroll">
          <template #original>
            <CollapsibleSourceCard
              v-model:collapsed="inputCollapsed"
              :title="t('video.promptLabel')"
              :summary="state.originalPrompt"
              class="video-original"
            >
              <template #summary-extra>
                <VideoReverseAction :disabled="workspaceBusy" :compact="isCompact" />
              </template>
              <InputPanel v-model="state.originalPrompt" test-id-prefix="video" :compact="isCompact"
                :label="t('video.promptLabel')" :placeholder="t('video.placeholder')"
                :selected-model="selectedTextModelKey" :model-label="t('promptOptimizer.optimizeModel')" :template-label="t('imageWorkspace.input.optimizeTemplate')"
                :button-text="t('imageWorkspace.input.optimizePrompt')" :compact-button-text="t('common.optimize')" :loading-text="t('common.loading')" :loading="session.optimizing"
                :enable-variable-extraction="!!variableInputData"
                v-bind="variableInputData || {}"
                :disabled="!selectedTextModelKey || !selectedTemplateId || !templateOptions.length || !!uploading || session.iterating"
                @variable-extracted="handleVariableExtracted"
                @add-missing-variable="handleAddMissingVariable"
                @submit="writePrompt()">
                <template #header-actions>
                  <WorkspaceGardenMenu v-if="!inputCollapsed" :compact="isCompact" :disabled="workspaceBusy" />
                  <VideoReverseAction v-if="!inputCollapsed" :disabled="workspaceBusy" :compact="isCompact" />
                </template>
                <template #header-extra>
                  <NButton quaternary size="small" :aria-label="t('common.collapse')" @click="inputCollapsed = true">
                    <template #icon><ChevronUp /></template>
                  </NButton>
                </template>
                <template #input-extra>
                  <div class="video-image-input">
                    <div class="video-image-mode">
                      <NRadioGroup :value="state.capabilityMode" size="small" :disabled="imageInputBusy"
                        :aria-label="t('video.imageMode')" @update:value="setCapabilityMode">
                        <NRadioButton value="text2video" data-testid="video-input-mode-text2video">{{ t('video.textMode') }}</NRadioButton>
                        <NRadioButton value="frames" data-testid="video-input-mode-frames">{{ t('video.frameMode') }}</NRadioButton>
                        <NRadioButton value="references" data-testid="video-input-mode-references">{{ t('video.referenceMode') }}</NRadioButton>
                      </NRadioGroup>
                      <NText v-if="state.capabilityMode === 'references'" depth="2" class="video-note">
                        {{ t('video.refLimit', { count: referenceItems.length, max: refLimit }) }}
                      </NText>
                      <NButton v-else-if="state.capabilityMode === 'frames' && session.firstFrame && session.lastFrame" size="tiny" text
                        data-testid="video-frame-swap" :disabled="imageInputBusy" @click="swapFrames">
                        <template #icon><ArrowLeftRight /></template>
                        {{ t('video.swapFrames') }}
                      </NButton>
                    </div>
                    <ReferenceImagePicker v-if="state.capabilityMode === 'references'"
                      :items="referenceItems" :hint="referenceItems.length ? t('video.refsHint') : ''"
                      accept="image/png,image/jpeg,image/webp" :max="refLimit" reorderable
                      :compact="isCompact" :disabled="imageInputBusy" :loading="uploading === 'reference_image'"
                      upload-test-id="video-reference-upload" list-test-id="video-reference-list"
                      card-test-id-prefix="video-reference-card" upload-card-test-id="video-reference-upload-card"
                      @select-files="uploadFiles"
                      @remove="index => removeImage(session.referenceImages[index])" @reorder="reorderReferences" />
                    <div v-else-if="state.capabilityMode === 'frames'" class="video-frame-grid">
                      <ReferenceImagePicker v-for="slot in frameSlots" :key="slot.role" :items="slot.items"
                        :label="slot.label" :upload-text="slot.uploadText" :disabled="slot.disabled || imageInputBusy"
                        :loading="uploading === slot.role" accept="image/png,image/jpeg,image/webp" :max="1"
                        :multiple="false" replaceable preview-fit="contain" :compact="isCompact"
                        :upload-test-id="slot.testId + '-upload'" :preview-test-id="slot.testId + '-preview'"
                        @select-files="files => uploadFiles(files, slot.role)" @remove="removeImage(slot.image)" />
                    </div>
                  </div>
                </template>
                <template #model-select>
                  <TextModelSelector v-model="selectedTextModelKey" :options="textModelOptions" parameters
                    :aria-label="t('promptOptimizer.optimizeModel')" :disabled="session.optimizing || session.iterating" size="medium"
                    @focus="refreshTextModels" @config="id => openModels('text', id)" />
                </template>
                <template #template-select>
                  <SelectWithConfig data-testid="video-template-select" :model-value="selectedTemplateId" :options="templateOptions"
                    :get-primary="OptionAccessors.getPrimary" :get-secondary="OptionAccessors.getSecondary" :get-value="OptionAccessors.getValue"
                    :aria-label="t('imageWorkspace.input.optimizeTemplate')" :placeholder="t('template.select')" :config-text="t('template.configure')"
                    :disabled="session.optimizing || session.iterating" size="medium" filterable show-config-action show-empty-config-c-t-a
                    @update:model-value="id => session.updateTemplate(typeof id === 'string' ? id : null)"
                    @focus="refreshTemplates" @config="openTemplates('videoOptimize')" />
                </template>
              </InputPanel>
            </CollapsibleSourceCard>
          </template>

          <template #workspace>
            <TestSourceLinkedCard class="compact-result-card video-editor-card"
              content-style="height: 100%; max-height: 100%; overflow: hidden;">
              <div class="video-editor">
                <PromptPanel ref="panel" v-model:optimized-prompt="state.optimizedPrompt"
                  test-id="video" initial-view-mode="source" :mobile-layout="isCompact" :enable-evaluation="false"
                  :original-prompt="state.originalPrompt" :versions="session.versions" :current-version-id="state.currentVersionId || ''"
                  :is-optimizing="session.optimizing" :is-iterating="session.iterating" optimization-mode="user"
                  :show-preview="true"
                  iterate-template-type="videoIterate" :selected-iterate-template="iterateTemplate"
                  @update:selected-iterate-template="template => session.updateIterateTemplate(template?.id ?? null)"
                  @iterate="payload => writePrompt(payload)" @open-template-manager="openTemplates"
                  @open-preview="openPromptPreview"
                  @switch-version="selectVersion" @switch-to-v0="selectOriginal" @save-local-edit="saveLocalEdit" @save-favorite="favorite" />
                <div v-if="state.optimizedPrompt.trim()" class="video-eval-strip">
                  <NButton size="tiny" secondary :loading="evaluating" :disabled="!selectedTextModelKey || workspaceBusy" @click="evaluate">
                    {{ t('video.evaluate') }}
                  </NButton>
                  <NButton v-if="currentEvaluation" size="tiny" quaternary @click="showEvaluation = true">
                    {{ t('video.viewEvaluation') }}
                  </NButton>
                </div>
                <NText v-if="imageListOnly" depth="2" class="video-note" role="status">{{ t('video.warning.imageListOnly') }}</NText>
              </div>
            </TestSourceLinkedCard>
          </template>
        </OptimizeWorkspaceLayout>
      </template>
      <template #right>
        <VideoTestPanel ref="testLayoutRef" v-model:config-expanded="testConfigExpanded" @reference-limit="refLimit = $event" :compact="isCompact"
          :edit-source="editTestSource" :input-pending="!!uploading" @scroll="rememberTestScroll">
          <template #utility>
            <WorkspaceUtilityMenu docked :compact="isCompact" test-id="video-workspace-utility-menu"
              :disabled="workspaceBusy || !!session.activeRun" @clear="clearWorkspace" />
          </template>
        </VideoTestPanel>
      </template>
    </WorkspaceSplitShell>
    <WorkspaceRegionSwitch v-if="isCompact" v-model="mobileRegion" :optimizing="session.optimizing || session.iterating" :testing="testing" />
    <TestSourcePreview v-model:show="showEvaluation" :title="t('video.viewEvaluation')" :content="currentEvaluation?.text || ''" :editable="false" />
    <PromptPreviewPanel v-model:show="showPromptPreview" :preview-content="previewContent"
      :missing-variables="missingVariables" :has-missing-variables="hasMissingVariables"
      :variable-stats="variableStats" :context-mode="previewContextMode" :render-phase="previewRenderPhase" />
  </section>
</template>
<script setup lang="ts">
import { computed, inject, onMounted, onUnmounted, ref, watch, type Ref } from 'vue'
import { NButton, NRadioButton, NRadioGroup, NText } from 'naive-ui'
import { ArrowLeftRight, ChevronUp } from '@lucide/vue'
import { useI18n } from 'vue-i18n'
import { v4 as uuid } from 'uuid'
import { MAX_STORED_VIDEO_REFERENCES, type ImageInputRef, type PromptRecord, type TemplateType,
  type VideoImageRef, type VideoReferenceRole } from '@prompt-optimizer/core'
import { OptionAccessors } from '../../utils/data-transformer'
import { useWorkspaceTemplatePicker } from '../../composables/workspaces/useWorkspaceTemplateSelection'
import SelectWithConfig from '../SelectWithConfig.vue'
import { useVideoCreateSession } from '../../stores/session/useVideoCreateSession'
import { getPiniaServices } from '../../plugins/pinia'
import { useImageInputPreparation } from '../../composables/image/useImageInputPreparation'
import { useToast } from '../../composables/ui/useToast'
import { useConfirmDialog } from '../../composables/ui/useConfirmDialog'
import type { SaveFavoriteData } from '../../composables/app/useAppFavorite'
import type { AppServices } from '../../types/services'
import WorkspaceSplitShell from '../common/WorkspaceSplitShell.vue'
import CollapsibleSourceCard from '../common/CollapsibleSourceCard.vue'
import { useWorkspacePresentation } from '../../composables/ui/useWorkspacePresentation'
import { useWorkspaceTextModelSelection } from '../../composables/workspaces/useWorkspaceTextModelSelection'
import InputPanel from '../InputPanel.vue'
import PromptPanel from '../PromptPanel.vue'
import PromptPreviewPanel from '../PromptPreviewPanel.vue'
import TestSourceLinkedCard from '../TestSourceLinkedCard.vue'
import { useLocalPromptPreviewPanel } from '../../composables/prompt/useLocalPromptPreviewPanel'
import { useTemporaryVariables } from '../../composables/variable/useTemporaryVariables'
import { useVariableAwareInputBridge } from '../../composables/variable/useVariableAwareInputBridge'
import type { VariableManagerHooks } from '../../composables/prompt/useVariableManager'
import WorkspaceUtilityMenu from '../common/WorkspaceUtilityMenu.vue'
import WorkspaceGardenMenu from '../common/WorkspaceGardenMenu.vue'
import WorkspaceRegionSwitch from '../common/WorkspaceRegionSwitch.vue'
import OptimizeWorkspaceLayout from '../common/OptimizeWorkspaceLayout.vue'
import TestSourcePreview from '../common/TestSourcePreview.vue'
import TextModelSelector from '../TextModelSelector.vue'
import VideoTestPanel from './VideoTestPanel.vue'
import VideoReverseAction from './VideoReverseAction.vue'
import ReferenceImagePicker, { type ReferenceImageItem } from '../media/ReferenceImagePicker.vue'
const session = useVideoCreateSession()
const state = computed(() => session.state)
const toast = useToast()
const dialog = useConfirmDialog()
const { t } = useI18n()
const openModels = inject<(tab: 'text', id?: string) => void>('openModelManager', () => {})
const openTemplates = inject<(type: TemplateType) => void>('openTemplateManager', () => {})
const saveFavorite = inject<(data: SaveFavoriteData) => void>('handleSaveFavorite')
const {
  isCompact, mobileRegion, testConfigExpanded, inputCollapsed, optimizeLayoutRef, testLayoutRef,
  rememberOptimizeScroll, rememberTestScroll, showOptimizationSection, resetMobileView,
} = useWorkspacePresentation('video-create')
const editTestSource = async (view: 'original' | 'workspace') => {
  if (view === 'original') inputCollapsed.value = false
  await showOptimizationSection(view)
}
const splitShellRef = ref<InstanceType<typeof WorkspaceSplitShell> | null>(null)
const servicesRef = inject<Ref<AppServices | null>>('services', ref(null))
const { textModelOptions, selectedTextModelKey, refreshTextModels } = useWorkspaceTextModelSelection(servicesRef, {
  get selectedTextModelKey() { return state.value.selectedTextModelKey },
  updateTextModel: key => { state.value.selectedTextModelKey = key },
})
const selectedTemplateId = computed({
  get: () => state.value.selectedTemplateId ?? '',
  set: (id: string) => session.updateTemplate(id || null),
})
const { options: templateOptions, refresh: refreshTemplates } =
  useWorkspaceTemplatePicker(servicesRef, 'videoOptimize', selectedTemplateId, true)
const panel = ref<InstanceType<typeof PromptPanel> | null>(null)
const iterateTemplateId = computed({
  get: () => state.value.selectedIterateTemplateId ?? '',
  set: (id: string) => session.updateIterateTemplate(id || null),
})
const { selected: iterateTemplate, refresh: refreshIterateTemplates } =
  useWorkspaceTemplatePicker(servicesRef, 'videoIterate', iterateTemplateId, true)
const refreshAllTemplates = async () => {
  await Promise.all([refreshTemplates(), refreshIterateTemplates()])
  panel.value?.refreshIterateTemplateSelect()
}
const refreshHistory = () => session.refreshHistory().catch(report)

const imageListOnly = ref(false)
const evaluating = ref(false)
const showEvaluation = ref(false)
const variableManager = inject<VariableManagerHooks | null>('variableManager', null)
const tempVarsManager = useTemporaryVariables()
const { temporaryVariables } = tempVarsManager
const {
  variableInputData,
  handleVariableExtracted,
  handleAddMissingVariable,
} = useVariableAwareInputBridge({
  enabled: computed(() => true),
  isReady: computed(() => variableManager?.isReady.value ?? false),
  globalVariables: computed(() => variableManager?.customVariables.value || {}),
  temporaryVariables,
  allVariables: computed(() => variableManager?.allVariables.value || {}),
  saveGlobalVariable: (name, value) => variableManager?.addVariable(name, value),
  saveTemporaryVariable: (name, value) => tempVarsManager.setVariable(name, value),
  logPrefix: 'VideoWorkspace',
})
const previewContextMode = computed(() => 'user' as const)
const previewVariables = computed<Record<string, string>>(() => ({
  ...(variableManager?.customVariables.value || {}),
  ...(temporaryVariables.value || {}),
  originalPrompt: state.value.originalPrompt.trim(),
  lastOptimizedPrompt: state.value.optimizedPrompt.trim(),
  currentPrompt: state.value.optimizedPrompt.trim(),
  userQuestion: state.value.optimizedPrompt.trim(),
}))
const {
  show: showPromptPreview,
  renderPhase: previewRenderPhase,
  previewContent,
  missingVariables,
  hasMissingVariables,
  variableStats,
  open: openLocalPromptPreview,
} = useLocalPromptPreviewPanel(previewVariables, previewContextMode)
const openPromptPreview = () => {
  openLocalPromptPreview(state.value.optimizedPrompt || state.value.originalPrompt || '', { renderPhase: 'test' })
}
const currentEvaluation = computed(() => {
  const { evaluation, optimizedPrompt } = state.value
  return evaluation?.prompt === optimizedPrompt ? evaluation : null
})
const uploading = ref<VideoReferenceRole>()
const imageInputBusy = computed(() => !!uploading.value || session.optimizing || session.iterating)
const thumbnails = ref<Record<string,string>>({})
let thumbnailRevision = 0
const { prepareInputRefs } = useImageInputPreparation()
const report = (e: unknown) => { const m = e instanceof Error ? e.message : String(e); toast.error(m.startsWith('video.error.') ? t(m) : m) }
const workspaceBusy = computed(() => session.busy || evaluating.value || !!uploading.value)
const testing = computed(() => session.submitting || session.activeRuns.some(run => run.status === 'queued' || run.status === 'running'))
const clearWorkspace = async () => {
  if (workspaceBusy.value || session.activeRun) return
  session.applyPrompt('', '')
  state.value.runs = []
  state.value.temporaryVariables = {}
  for (const [id, column] of Object.entries(state.value.columns)) {
    column.source = id === 'a' ? 'original' : 'workspace'
    delete column.variableOverrides
  }
  imageListOnly.value = false
  resetMobileView()
  try { if (!await session.saveSession()) throw new Error('video.error.save') } catch (e) { report(e) }
}
onMounted(() => {
  window.addEventListener('video-workspace-refresh-models', refreshTextModels)
  void refreshHistory()
  window.addEventListener('video-workspace-refresh-templates', refreshAllTemplates)
  window.addEventListener('prompt-optimizer:history-refresh', refreshHistory)
})
onUnmounted(() => {
  window.removeEventListener('video-workspace-refresh-models', refreshTextModels)
  window.removeEventListener('video-workspace-refresh-templates', refreshAllTemplates)
  window.removeEventListener('prompt-optimizer:history-refresh', refreshHistory)
  thumbnailRevision++
})
watch(() => state.value.images.map(i => i.id), async () => {
  const revision = ++thumbnailRevision
  const imgs = [...state.value.images]
  try {
    const entries = await Promise.all(imgs.map(async i => {
      const stored = await getPiniaServices()?.imageStorageService?.getImage(i.id)
      return [i.id, stored ? `data:${stored.metadata.mimeType};base64,${stored.data}` : '']
    }))
    if (revision === thumbnailRevision) thumbnails.value = Object.fromEntries(entries)
  } catch (e) { report(e) }
}, { immediate: true })
const imageItem = (image: VideoImageRef, label: string): ReferenceImageItem => ({
  id: image.id,
  src: thumbnails.value[image.id] || '',
  label,
  alt: image.name,
  title: image.name,
  downloadFilename: image.name,
  removeAriaLabel: t('video.removeRef', { name: image.name }),
})
const refLimit = ref(MAX_STORED_VIDEO_REFERENCES)
const referenceItems = computed(() => session.referenceImages.map((image, index) => ({
  ...imageItem(image, t('imageWorkspace.input.imageLabel', { index: index + 1 })),
  key: index + ':' + image.id,
})))
const frameSlots = computed(() => [
  {
    role: 'first_frame' as const, image: session.firstFrame, testId: 'video-first-frame',
    label: t('video.roles.first_frame'), disabled: false, uploadText: '',
  },
  {
    role: 'last_frame' as const, image: session.lastFrame, testId: 'video-last-frame',
    label: t('video.optionalLastFrame'), disabled: !session.firstFrame,
    uploadText: session.firstFrame ? '' : t('video.addFirstFrame'),
  },
].map(slot => ({ ...slot, items: slot.image ? [imageItem(slot.image, slot.image.name)] : [] })))
const persistImageInput = async () => {
  try {
    if (!await session.saveSession()) throw new Error('video.error.save')
  } catch (e) { report(e) }
}
const setCapabilityMode = async (mode: string | number | boolean) => {
  if ((mode !== 'references' && mode !== 'frames' && mode !== 'text2video') || mode === state.value.capabilityMode || imageInputBusy.value) return
  state.value.capabilityMode = mode
  await persistImageInput()
}
const uploadFiles = async (files: File[], role: VideoReferenceRole = 'reference_image') => {
  if (!files.length || imageInputBusy.value) return
  if (role === 'reference_image' && files.length + referenceItems.value.length > refLimit.value) {
    report(new Error('video.error.references'))
    return
  }
  const draft = state.value
  uploading.value = role
  try {
    const inputs = await prepareInputRefs(files)
    if (inputs && draft === state.value) {
      await session.addImages(inputs.map((payload, i) => ({ payload, name: files[i].name })), role)
    }
  } catch (e) { report(e) } finally { uploading.value = undefined }
}
const removeImage = async (image?: VideoImageRef) => {
  if (!image || imageInputBusy.value) return
  const index = state.value.images.indexOf(image)
  if (index < 0) return
  if (image.role === 'first_frame' && session.lastFrame) {
    toast.info(t('video.removeLastFirst'))
    return
  }
  state.value.images.splice(index, 1)
  await persistImageInput()
}
const reorderReferences = async (fromIndex: number, toIndex: number) => {
  if (imageInputBusy.value || fromIndex === toIndex) return
  const images = state.value.images
  const from = images.indexOf(session.referenceImages[fromIndex])
  const to = images.indexOf(session.referenceImages[toIndex])
  if (from < 0 || to < 0) return
  const [moved] = images.splice(from, 1)
  images.splice(to, 0, moved)
  await persistImageInput()
}
const swapFrames = async () => {
  const { firstFrame, lastFrame } = session
  if (!firstFrame || !lastFrame || imageInputBusy.value) return
  firstFrame.role = 'last_frame'
  lastFrame.role = 'first_frame'
  await persistImageInput()
}
const selectVersion = (record: PromptRecord) => {
  state.value.currentChainId = record.chainId
  state.value.currentVersionId = record.id
  state.value.optimizedPrompt = state.value.lastGeneratedPrompt = record.optimizedPrompt
  imageListOnly.value = false
}
const selectOriginal = (root: PromptRecord) => {
  state.value.currentChainId = root.chainId
  state.value.currentVersionId = null
  state.value.optimizedPrompt = state.value.lastGeneratedPrompt = root.originalPrompt
  imageListOnly.value = false
}

type Revision = { originalPrompt: string; optimizedPrompt: string; iterateInput: string }

const writePrompt = async (revision?: Revision) => {
  const services = getPiniaServices()
  if (!services || imageInputBusy.value) return
  const s = state.value
  const brief = s.originalPrompt.trim()
  const previous = s.optimizedPrompt
  const base = revision?.optimizedPrompt ?? previous
  const modelKey = s.selectedTextModelKey
  const templateId = revision ? s.selectedIterateTemplateId : s.selectedTemplateId
  if (!modelKey) { report(new Error('video.error.textModel')); return }
  if (!templateId || (revision ? !base.trim() || !revision.iterateInput.trim() : !brief)) return
  if (!revision && previous && previous !== s.lastGeneratedPrompt && !await dialog.warning({
    title: t('video.replace'), content: t('video.replaceHint'), positiveText: t('imageWorkspace.input.optimizePrompt'), negativeText: t('common.cancel'),
  })) return
  if (imageInputBusy.value || s !== state.value) return
  if (revision) session.iterating = true
  else session.optimizing = true

  try {
    // Wait for legacy drafts to acquire their saved version ID before binding an iteration.
    if (revision && !session.historyReady) await session.refreshHistory()
    const selectedVersion = session.currentVersion
    const versionId = s.currentVersionId
    const chainId = selectedVersion?.chainId ?? session.versions[0]?.chainId
    const rootTemplateId = s.selectedTemplateId ?? ''
    const { capabilityMode } = s
    const refs = session.activeImages.map(image => ({ ...image }))
    const variables = {
      hasReferenceImages: capabilityMode === 'references' && refs.length ? 'true' : '',
      hasFrameImages: capabilityMode === 'frames' && refs.length ? 'true' : '',
      referenceRoles: refs.map((image, index) => `${index + 1}. ${t('video.roles.' + image.role)}`).join('\n'),
    }
    const model = await services.modelManager.getModel(modelKey)
    if (!model) throw new Error('video.error.textModel')
    const generate = (images?: ImageInputRef[]) => revision
      ? services.promptService.iteratePrompt(brief, base, revision.iterateInput, modelKey, templateId, { variables, inputImages: images })
      : services.promptService.optimizePrompt({ optimizationMode: 'user', modelKey, templateId, targetPrompt: brief,
          advancedContext: { variables }, inputImages: images })

    const images = await session.resolveImages(refs)
    let prompt: string
    let usedImageListOnly = false
    try {
      prompt = await generate(images)
    } catch (error) {
      if (!images.length || !/does not support (?:streaming )?image understanding|image input is not supported/i.test(String(error))) throw error
      usedImageListOnly = true
      prompt = await generate()
    }

    const createRoot = (text: string) => services.historyManager.createNewChain({
      id: uuid(), type: 'videoOptimize', originalPrompt: brief || base, optimizedPrompt: text,
      modelKey: revision ? '' : modelKey, modelName: revision ? undefined : model.name,
      templateId: revision ? '' : rootTemplateId, timestamp: Date.now(),
    })
    let record: PromptRecord
    if (revision) {
      // A pasted draft needs a saved starting version so it can be compared with its first revision.
      const parent = selectedVersion ?? (!chainId ? (await createRoot(base)).rootRecord : undefined)
      const targetChainId = parent?.chainId ?? chainId
      if (!targetChainId) throw new Error('video.error.save')
      const fromOriginal = !parent
      const chain = await services.historyManager.addIteration({
        chainId: targetChainId, previousId: parent?.id,
        originalPrompt: brief || base, optimizedPrompt: prompt, modelKey, templateId, iterationNote: revision.iterateInput,
        metadata: { ...(fromOriginal ? { iterationBaseVersion: 0 } : {}),
          ...(base === parent?.optimizedPrompt ? {} : { iterationBasePrompt: base }) },
      })
      record = chain.currentRecord
    } else {
      record = (await createRoot(prompt)).currentRecord
    }

    const unchanged = s === state.value && s.optimizedPrompt === previous && s.originalPrompt.trim() === brief &&
      s.currentVersionId === versionId && s.capabilityMode === capabilityMode && JSON.stringify(session.activeImages) === JSON.stringify(refs) &&
      (revision ? s.selectedIterateTemplateId : s.selectedTemplateId) === templateId
    window.dispatchEvent(new Event('prompt-optimizer:history-refresh'))
    if (!unchanged) { toast.info(t('video.historyOnly')); return }
    selectVersion(record)
    imageListOnly.value = usedImageListOnly
    if (!await session.saveSession()) throw new Error('video.error.save')
    if (isCompact.value && mobileRegion.value === 'optimize') {
      inputCollapsed.value = true
      await showOptimizationSection('workspace')
    }
  } catch (error) { report(error) } finally { session.optimizing = false; session.iterating = false }
}
const saveLocalEdit = async ({ note }: { note?: string }) => {
  const history = getPiniaServices()?.historyManager
  const s = state.value
  if (!history || !s.currentChainId || !s.optimizedPrompt.trim() || session.optimizing || session.iterating) return
  session.iterating = true
  const text = s.optimizedPrompt
  const versionId = s.currentVersionId
  try {
    const chain = await history.addIteration({ chainId: s.currentChainId, previousId: versionId ?? undefined,
      originalPrompt: s.originalPrompt.trim() || text, optimizedPrompt: text, templateId: '', modelKey: '', iterationNote: note })
    window.dispatchEvent(new Event('prompt-optimizer:history-refresh'))
    if (s === state.value && s.optimizedPrompt === text && s.currentVersionId === versionId) {
      selectVersion(chain.currentRecord)
      if (!await session.saveSession()) throw new Error('video.error.save')
    }
  } catch (error) { report(error) } finally { session.iterating = false }
}
const favorite = () => saveFavorite?.({ content: state.value.optimizedPrompt, originalContent: state.value.originalPrompt,
  prefill: { functionMode: 'video' } })
const evaluate = async () => {
  const service = getPiniaServices()?.evaluationService
  if (!service || evaluating.value) return
  evaluating.value = true
  const s = state.value, prompt = s.optimizedPrompt
  try {
    const result = await service.evaluate({ type: 'prompt-only', mode: { functionMode: 'video', subMode: 'create' },
      target: { workspacePrompt: prompt, referencePrompt: s.originalPrompt }, evaluationModelKey: s.selectedTextModelKey })
    s.evaluation = { prompt, text: [`${result.score.overall}/100 · ${result.summary}`, ...result.improvements].join('\n') }
    showEvaluation.value = !!currentEvaluation.value
  } catch (e) { report(e) } finally { evaluating.value = false }
}
defineExpose({ isUpdateBusy: () => workspaceBusy.value })
</script>
<style scoped>
.video-workspace { width: 100%; height: 100%; min-height: 0; position: relative; flex: 1; }

.video-image-input { display: grid; min-width: 0; gap: var(--ui-space-2); container-type: inline-size; }
.video-image-mode {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--ui-space-2);
  padding: var(--ui-space-2);
  border-radius: var(--ui-radius-md);
  background: var(--ui-surface-subtle);
}
.video-image-mode .video-note { color: var(--ui-text-2); }
.video-frame-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.video-frame-grid :deep(.image-card) { width: 100%; min-width: 0; }
.video-frame-grid :deep(.image-card__preview-wrap) { height: 84px; aspect-ratio: auto; }
.video-frame-grid :deep(.image-upload-card--empty) { min-height: 84px; min-width: 0; }
@container (max-width: 380px) {
  .video-frame-grid { grid-template-columns: minmax(0, 1fr); }
  .video-frame-grid :deep(.image-upload-card--empty) { min-height: 60px; }
}
.video-note { font-size: var(--ui-text-xs); }
.video-eval-strip { display: flex; align-items: center; gap: 6px; padding-top: 6px; border-top: 1px solid var(--ui-divider); }
.video-editor-card { flex: 1; min-height: 200px; overflow: hidden; }
.video-editor { display: flex; flex-direction: column; height: 100%; min-height: 0; }
</style>
