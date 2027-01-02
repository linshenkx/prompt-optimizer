<template>
  <div :class="{ 'compact-two-region': isCompact }" class="image-multiimage-workspace" data-testid="workspace" data-mode="image-multiimage">
    <WorkspaceSplitShell
      ref="splitShellRef"
      :compact="isCompact"
      :mobile-region="mobileRegion"
      :left-pct="session.layout.mainSplitLeftPct"
      split-class="image-multiimage-split"
      style="gap: 12px"
      :divider-aria-label="t('workspace.regions')"
      @update:left-pct="session.setMainSplitLeftPct"
    >
      <template #left>
        <OptimizeWorkspaceLayout ref="optimizeLayoutRef" :compact="isCompact" @scroll="rememberOptimizeScroll">
    <template #original>
          <CollapsibleSourceCard
            v-model:collapsed="sourceCollapsed"
            :title="t('imageWorkspace.input.originalPrompt')"
            :summary="promptSummary"
            :feedback-key="sourceAreaFeedback.original.key"
            :feedback-tone="sourceAreaFeedback.original.tone"
            :source-tone="sourceAreaFeedback.original.sourceTone"
          >
            <NSpace class="input-panel-stack" vertical :size="16">
              <NFlex class="input-panel-heading" justify="space-between" align="center" :wrap="false">
                <NFlex align="center" :size="6" :wrap="false" style="min-width: 0;">
                  <NText class="input-panel-title ui-panel-title" :depth="1">{{ t('imageWorkspace.input.originalPrompt') }}</NText>
                  <SourceAssetBadge v-if="resolveSourceAssetRef(session.origin, session.assetBinding)" :source="resolveSourceAssetRef(session.origin, session.assetBinding)!" />
                </NFlex>
                <NFlex class="input-panel-heading-group" align="center" :size="8">
                  <WorkspaceGardenMenu :compact="isCompact" :disabled="optimizing || isIterating || isAnyVariantRunning" />
                  <NButton quaternary size="small" :title="t('common.expand')" @click="openFullscreen"><template #icon><NIcon :size="16"><UiMaximize2 /></NIcon></template></NButton>
                  <NButton quaternary size="small" :title="t('common.collapse')" @click="isInputPanelCollapsed = true"><template #icon><NIcon :size="16"><UiChevronUp /></NIcon></template></NButton>
                </NFlex>
              </NFlex>

              <VariableAwareInput
                v-if="variableInputData"
                data-testid="image-multiimage-input"
                :model-value="originalPrompt"
                :readonly="optimizing || isIterating"
                :placeholder="t('imageWorkspace.input.multiImagePromptPlaceholder')"
                :autosize="isCompact ? { minRows: 2, maxRows: compactInputRows } : { minRows: 4, maxRows: 12 }"
                clearable
                show-count
                v-bind="variableInputData"
                @update:model-value="handleOriginalPromptInput"
                @variable-extracted="handleVariableExtracted"
                @add-missing-variable="handleAddMissingVariable"
              />
              <NInput
                v-else
                :value="originalPrompt"
                type="textarea"
                data-testid="image-multiimage-input"
                :placeholder="t('imageWorkspace.input.multiImagePromptPlaceholder')"
                :autosize="isCompact ? { minRows: 2, maxRows: compactInputRows } : { minRows: 4, maxRows: 12 }"
                clearable
                show-count
                :disabled="optimizing || isIterating"
                @update:value="handleOriginalPromptInput"
              />

              <ReferenceImagePicker
                :items="referenceItems"
                :label="t('imageWorkspace.input.image')"
                :hint="session.inputImages.length ? `${imageInputHint} · ${imageRequestSizeHint}` : imageInputHint"
                accept="image/png,image/jpeg"
                :multiple="true"
                :reorderable="true"
                :compact="isCompact"
                :disabled="optimizing || isIterating"
                upload-test-id="image-multiimage-upload"
                list-test-id="image-multiimage-card-list"
                card-test-id-prefix="image-multiimage-card"
                upload-card-test-id="image-multiimage-upload-card"
                @select-files="handleFilesSelected"
                @remove="(_, item) => removeImage(item.id)"
                @reorder="reorderImages"
              />

              <OptimizationControls :compact="isCompact">
                <template #model><TextModelSelector parameters
                      data-testid="image-multiimage-text-model-select"
                      v-model="selectedTextModelKey"
                      :options="textModelOptions"
                      :placeholder="t('imageWorkspace.input.modelPlaceholder')"
                      size="medium"
                      :disabled="optimizing || isIterating"
                      @focus="handleTextModelSelectFocus"
                      @config="() => appOpenModelManager && appOpenModelManager('text')"
                    /></template>
                <template #template><SelectWithConfig
                      data-testid="image-multiimage-template-select"
                      v-model="selectedTemplateIdForSelect"
                      :options="templateOptions"
                      :getPrimary="OptionAccessors.getPrimary"
                      :getSecondary="OptionAccessors.getSecondary"
                      :getValue="OptionAccessors.getValue"
                      :placeholder="t('imageWorkspace.input.templatePlaceholder')"
                      size="medium"
                      :disabled="optimizing || isIterating"
                      filterable
                      :show-config-action="!!appOpenTemplateManager"
                      :show-empty-config-c-t-a="true"
                      @focus="handleTemplateSelectFocus"
                      @config="() => onOpenTemplateManager('multiimageOptimize')"
                    /></template>
                <template #actions><NButton v-if="!isCompact"
                      type="default"
                      size="medium"
                      data-testid="image-multiimage-analyze-button"
                      :loading="isAnalyzing"
                      :disabled="isAnalyzing || optimizing || isIterating || !originalPrompt.trim()"
                      @click="handleAnalyzePrompt"
                    >
                      {{ isAnalyzing ? t('promptOptimizer.analyzing') : t('promptOptimizer.analyze') }}
                    </NButton>
                    <NButton
                      v-if="optimizing"
                      type="error"
                      secondary
                      size="medium"
                      data-testid="image-multiimage-cancel-optimize"
                      @click="cancelOptimization"
                    >
                      {{ t('imageWorkspace.input.cancelOptimization') }}
                    </NButton>
                    <NButton
                      v-else
                      type="primary"
                      size="medium"
                      data-testid="image-multiimage-optimize"
                      :aria-label="isCompact ? t('common.optimize') : undefined"
                      :disabled="isAnalyzing || isIterating || !canOptimize"
                      @click="optimizePrompt"
                    >
                      {{ t('common.optimize') }}
                    </NButton></template>
              </OptimizationControls>
            </NSpace>
          </CollapsibleSourceCard>

          </template>
    <template #workspace><TestSourceLinkedCard class="compact-result-card"
            :style="{ flex: 1, minHeight: '200px', overflow: 'hidden' }"
            content-style="height: 100%; max-height: 100%; overflow: hidden;"
            :feedback-key="sourceAreaFeedback.workspace.key"
            :feedback-tone="sourceAreaFeedback.workspace.tone"
            :source-tone="sourceAreaFeedback.workspace.sourceTone"
          >
            <PromptPanelUI :mobile-layout="isCompact" :enable-evaluation="!isCompact"
              v-if="services && services.templateManager"
              test-id="image-multiimage"
              ref="promptPanelRef"
              v-model:optimized-prompt="optimizedPrompt"
              :reasoning="optimizedReasoning"
              :original-prompt="originalPrompt"
              :is-optimizing="optimizing"
              :is-iterating="isIterating"
              v-model:selected-iterate-template="selectedIterateTemplate"
              :versions="currentVersions"
              :current-version-id="currentVersionId"
              :source-feedback-key="sourceAreaFeedback.workspace.key"
              :source-feedback-tone="sourceAreaFeedback.workspace.tone"
              :source-feedback-version="sourceAreaFeedback.workspace.resolvedVersion"
              :optimization-mode="optimizationMode"
              :advanced-mode-enabled="advancedModeEnabled"
              :show-preview="true"
              evaluation-type-override="prompt-only"
              iterate-template-type="imageIterate"
              @iterate="handleIteratePrompt"
              @openTemplateManager="onOpenTemplateManager"
              @switchVersion="handleSwitchVersion"
              @save-favorite="handleSaveFavorite"
              @save-local-edit="handleSaveLocalEdit"
              @apply-improvement="handleApplyImprovement"
              @apply-patch="handleApplyPatch"
              @open-preview="handleOpenPromptPreview"
            />
          </TestSourceLinkedCard></template>
  </OptimizeWorkspaceLayout>
      </template>
      <template #right>
        <VariantTestWorkspaceLayout ref="testLayoutRef" :compact="isCompact" v-model:config-expanded="testConfigExpanded"
    :variants="mobileVariants" @run-all="runAllVariants"
    @scroll="rememberTestScroll">
    <template #input><TemporaryVariablesPanel :compact="isCompact"
            :manager="temporaryVariablePanelManager"
            :disabled="optimizing || isAnyVariantRunning"
            :show-generate-values="true"
            :is-generating="isGenerating"
            @generate-values="handleGenerateValues"
          /></template>
    <template #global-controls><TestWorkspaceToolbar v-model:count="testColumnCountModel"
      help-topic="multiimage-workspace" :compact="isCompact" :running="isAnyVariantRunning" :can-use-four-columns="canUseFourColumns"
      run-test-id="image-multiimage-test-run-all" column-test-id-prefix="image-multiimage-columns"
      @run="runAllVariants">
      <template #actions>
        <SaveTestResultExamplesBatchButton
          sub-mode-key="image-multiimage"
          :content="optimizedPrompt || originalPrompt"
          :original-content="originalPrompt"
          function-mode="image"
          image-sub-mode="multiimage"
          :variant-ids="saveExampleReadyVariantIds"
          :disabled="isAnyVariantRunning"
          test-id="save-test-examples-batch-image-multiimage"
        />
      </template>
      <template #utility>
        <WorkspaceUtilityMenu docked :compact="isCompact"
          :disabled="optimizing || isIterating || isAnyVariantRunning"
          :source="resolveSourceAssetRef(session.origin, session.assetBinding)"
          test-id="image-multiimage-workspace-utility-menu"
          @clear="handleClearContent"
        />
      </template>
    </TestWorkspaceToolbar></template>
    <template #variant-controls><NCard v-if="isCompact" class="test-variant-controls" size="small" :style="{ flexShrink: 0 }">
            <div class="variant-deck" :style="{ gridTemplateColumns: isCompact ? 'minmax(0, 1fr)' : testGridTemplateColumns }">
              <div  v-for="id in activeVariantIds" :key="id" class="variant-cell">
                <div
                  class="variant-cell__controls"
                  :class="{ 'variant-cell__controls--stacked': useStackedVariantControls }"
                >


                  <div class="variant-cell__actions">
                                        <button v-if="isCompact" type="button" class="test-config-group-label" :aria-label="t('workspace.viewPrompt') + ' ' + id.toUpperCase()" @click="previewMobileSource(id)">{{ id.toUpperCase() }}</button>
                    <div class="variant-cell__version"><NText v-if="isCompact" depth="2" class="test-settings-label">{{ t('workspace.promptVersion') }}</NText><TestPanelVersionSelect :preview-source="() => readVariantSource(id)" @preview="previewMobileSource(id)"
                      :value="variantVersionModels[id].value"
                      :options="versionOptions"
                      :disabled="variantRunning[id]"
                      :test-id="getVariantVersionTestId(id)"
                      @update:value="(value) => handleVariantVersionChange(id, value)"
                    /></div>

                    <div class="variant-cell__model"><NText v-if="isCompact" depth="2" class="test-settings-label">{{ t('test.model') }}</NText>
                      <ImageModelSelector parameters
                        :data-testid="getVariantModelTestId(id)"
                        :model-value="variantModelKeyModels[id].value"
                        @update:model-value="(value) => { variantModelKeyModels[id].value = String(value ?? '') }"
                        :options="imageModelOptions"
                        :placeholder="t('imageWorkspace.generation.imageModelPlaceholder')"
                        size="small"
                        :disabled="variantRunning[id]"
                        :show-config-action="!!appOpenModelManager"
                        @focus="refreshImageModelsHandler"
                        @config="() => appOpenModelManager && appOpenModelManager('image')"
                        style="min-width: 0; width: 100%;"
                      />
                      <ColumnVariableOverrideControl :column-label="getVariantLabel(id)" :variable-names="colOverrides.getVariableNames(id)" :shared-variables="mergedGenerationVariables" :overrides="colOverrides.getOverrides(id)" :disabled="variantRunning[id]" :test-id="`image-multi-col-var-${id}`" @update="(n, v) => colOverrides.setOverride(id, n, v)" @reset="colOverrides.resetOverrides(id)" />
                      <NText
                        v-if="shouldShowVariantModelWarning(id)"
                        class="variant-cell__support"
                        type="error"
                        :depth="2"
                      >
                        {{ getVariantModelSupportState(id).message }}
                      </NText>
                    </div>


                  </div>
                </div>
              </div>
            </div>
          </NCard></template>
    <template #results><div class="variant-results-wrap">
            <div class="variant-results" :style="{ gridTemplateColumns: isCompact ? 'repeat(2, minmax(0, 1fr))' : testGridTemplateColumns }">
              <NCard
                v-for="id in activeVariantIds"
                :key="id"
                size="small"
                class="variant-result-card"
                content-style="padding: 0; height: 100%; max-height: 100%; overflow: hidden;"
              >
                <div v-if="!isCompact" class="ui-column-header">
                  <TestVariantConfig :preview-source="() => readVariantSource(id)"
                    :label="getVariantLabel(id)" :version="variantVersionModels[id].value" :version-options="versionOptions"
                    :model-key="variantModelKeyModels[id].value"
                    :running="variantRunning[id]" :disabled="variantRunning[id]"
                    :run-disabled="variantRunning[id] || isVariantModelUnsupported(id)" :run-tooltip="getVariantRunTooltip(id)"
                    :feedback-tone="variantSourceFeedback[id].tone" :feedback-key="variantSourceFeedback[id].key"
                    :version-test-id="getVariantVersionTestId(id)" :model-test-id="getVariantModelTestId(id)" :run-test-id="getVariantRunTestId(id)"
                    @update:version="handleVariantVersionChange(id, $event)"
                    @update:model-key="variantModelKeyModels[id].value = $event"
                    @preview="previewMobileSource(id)" @run="runVariant(id)" @config="() => appOpenModelManager && appOpenModelManager('image')">
                    <template #model>
                      <ImageModelSelector parameters :aria-label="getVariantLabel(id) + ' ' + t('test.model')"
                        :data-testid="getVariantModelTestId(id)"
                        :model-value="variantModelKeyModels[id].value"
                        @update:model-value="(value) => { variantModelKeyModels[id].value = String(value ?? '') }"
                        :options="imageModelOptions"
                        :placeholder="t('imageWorkspace.generation.imageModelPlaceholder')"
                        size="small"
                        :disabled="variantRunning[id]"
                        :show-config-action="!!appOpenModelManager"
                        @focus="refreshImageModelsHandler"
                        @config="() => appOpenModelManager && appOpenModelManager('image')"
                        style="min-width: 0; width: 100%;"
                      />
                      <ColumnVariableOverrideControl :column-label="getVariantLabel(id)" :variable-names="colOverrides.getVariableNames(id)" :shared-variables="mergedGenerationVariables" :overrides="colOverrides.getOverrides(id)" :disabled="variantRunning[id]" :test-id="`image-multi-col-var-${id}`" @update="(n, v) => colOverrides.setOverride(id, n, v)" @reset="colOverrides.resetOverrides(id)" />
                      <NText
                        v-if="shouldShowVariantModelWarning(id)"
                        class="variant-cell__support"
                        type="error"
                        :depth="2"
                      >
                        {{ getVariantModelSupportState(id).message }}
                      </NText>
                    </template>
                  </TestVariantConfig>
                </div>
                <MobileTestResultHeader v-if="isCompact" :variant="mobileVariants.find(item => item.id === id)!"
                  :busy="isAnyVariantRunning" @run="runVariant(id)" />
                <div class="result-container">
                  <div class="result-body">
                  <template v-if="hasVariantResult(id)">
                    <NSpace class="image-result-content" item-class="image-result-item" vertical :size="12" style="padding: 12px;">
                      <NFlex class="image-result-utility" justify="end" align="center">
                        <SaveTestResultExampleButton
                          sub-mode-key="image-multiimage"
                          :variant-id="id"
                          :content="optimizedPrompt || originalPrompt"
                          :original-content="originalPrompt"
                          function-mode="image"
                          image-sub-mode="multiimage"
                          :disabled="variantRunning[id]"
                          :test-id="`save-test-example-image-multiimage-${id}`"
                        />
                      </NFlex>
                      <AppPreviewImage class="image-result-media"
                        v-if="getVariantResult(id)?.images?.[0]"
                        :data-testid="getVariantImageTestId(id)"
                        :src="getImageSrc(getVariantResult(id)?.images?.[0])"
                        object-fit="contain"
                        :img-props="{
                          style: {
                            width: '100%',
                            height: 'auto',
                            display: 'block',
                          },
                        }"
                      />
                      <NCard class="image-result-prompt" v-if="getVariantResult(id)?.text" size="small" :title="t('imageWorkspace.results.textOutput')">
                        <NText :depth="2" style="white-space: pre-wrap; line-height: 1.5;">{{ getVariantResult(id)?.text }}</NText>
                      </NCard>

                      <ImageTokenUsage :compact="isCompact"
                        :metadata="getVariantResult(id)?.metadata"
                        :image="getVariantResult(id)?.images?.[0]"
                        :input-images-info="getVariantInputImagesInfo(id)"
                      />

                      <NSpace class="image-result-actions" justify="center" :size="8">
                        <MediaHandoffMenu :source="getVariantResult(id)?.images?.[0]" :disabled="variantRunning[id] || !getVariantResult(id)?.images?.[0]" :test-id="`media-handoff-multi-${id}`" />
                        <NButton size="small" :disabled="!getVariantResult(id)?.images?.[0]" @click="downloadImageFromResult(getVariantResult(id)?.images?.[0])">
                          <template #icon>
                            <NIcon :size="16">
                              <UiDownload />
                            </NIcon>
                          </template>
                          {{ t('imageWorkspace.results.download') }}
                        </NButton>
                        <NButton v-if="getVariantResult(id)?.text" size="small" secondary @click="copyImageText(String(getVariantResult(id)?.text || ''))">
                          <template #icon>
                            <NIcon :size="16">
                              <UiCopy />
                            </NIcon>
                          </template>
                          {{ t('imageWorkspace.results.copyText') }}
                        </NButton>
                      </NSpace>
                    </NSpace>
                  </template>
                  <StudioEmptyState
                      v-else
                      :icon="ImageIcon"
                      :title="isImageModelListReady && imageModelOptions.length === 0 ? t('imageWorkspace.results.noImageModelTitle') : t('imageWorkspace.results.noGenerationResult')"
                      :description="isImageModelListReady && imageModelOptions.length === 0 ? t('imageWorkspace.results.noImageModelDescription') : undefined"
                      :compact="isCompact"
                      surface="canvas"
                  >
                      <template v-if="isImageModelListReady && imageModelOptions.length === 0 && appOpenModelManager" #extra>
                          <NButton
                              size="small"
                              type="primary"
                              data-testid="image-empty-configure-model"
                              @click="appOpenModelManager('image')"
                          >
                              {{ t('imageWorkspace.results.configureImageModel') }}
                          </NButton>
                      </template>
                  </StudioEmptyState>
                  </div>
                </div>
              </NCard>
            </div>
          </div></template>
  </VariantTestWorkspaceLayout>
      </template>
    </WorkspaceSplitShell>
    <WorkspaceRegionSwitch v-if="isCompact" v-model="mobileRegion" :optimizing="optimizing" :testing="isAnyVariantRunning" />
    <TestSourcePreview v-model:show="showMobileSource" :title="t('workspace.viewPrompt')" :content="mobileSourceContent"
      :editable="mobileSourceEditable" @edit="editMobileSource" />


    <EvaluationPanel
      v-model:show="evaluation.isPanelVisible.value"
      :is-evaluating="panelProps.isEvaluating"
      :result="panelProps.result"
      :stream-content="panelProps.streamContent"
            :output-record="panelProps.outputRecord"
      :error="panelProps.error"
      :current-type="panelProps.currentType"
      :score-level="panelProps.scoreLevel"
      :rewrite-recommendation="panelProps.rewriteRecommendation"
      :rewrite-reasons="panelProps.rewriteReasons"
      :stale="activeEvaluationStale"
      :stale-message="activeEvaluationStaleMessage"
      :disable-evaluate="activeEvaluationDisableEvaluate"
      :disable-evaluate-reason="activeEvaluationDisableReason"
      :can-rewrite-from-evaluation="false"
      @apply-local-patch="handleApplyPatch"
      @apply-improvement="handleApplyImprovement"
      @re-evaluate="handleReEvaluateActive"
      @evaluate-with-feedback="handleEvaluateActiveWithFeedback"
      @clear="handleClearEvaluation"
      @retry="handleReEvaluateActive"
    />

    <FullscreenDialog
      v-model="isFullscreen"
      :title="t('imageWorkspace.input.originalPrompt')"
    >
      <NInput
        v-model:value="fullscreenValue"
        type="textarea"
        :placeholder="t('imageWorkspace.input.multiImagePromptPlaceholder')"
        :autosize="false"
        style="height: 100%; min-height: 0;"
        clearable
        show-count
        :disabled="optimizing"
      />
    </FullscreenDialog>

    <VariableValuePreviewDialog
      v-model:show="showPreviewDialog"
      :result="generationResult"
      @confirm="confirmBatchApply"
    />

    <PromptPreviewPanel
      v-model:show="showPromptPreview"
      :previewContent="previewContent"
      :missingVariables="missingVariables"
      :hasMissingVariables="hasMissingVariables"
      :variableStats="variableStats"
      :contextMode="previewContextMode"
      :renderPhase="previewRenderPhase"
    />
  </div>
</template>

<script setup lang="ts">
import OptimizationControls from '../OptimizationControls.vue'
import TestWorkspaceToolbar from '../TestWorkspaceToolbar.vue'
import TestVariantConfig from '../TestVariantConfig.vue'
import ImageModelSelector from '../ImageModelSelector.vue'
import { Image as ImageIcon, Maximize2 as UiMaximize2, ChevronUp as UiChevronUp, Download as UiDownload, Copy as UiCopy } from '@lucide/vue'
import StudioEmptyState from '../common/StudioEmptyState.vue'
import OptimizeWorkspaceLayout from '../common/OptimizeWorkspaceLayout.vue'
import VariantTestWorkspaceLayout from '../common/VariantTestWorkspaceLayout.vue'
import MobileTestResultHeader from '../common/MobileTestResultHeader.vue'
import WorkspaceRegionSwitch from '../common/WorkspaceRegionSwitch.vue'
import TestSourcePreview from '../common/TestSourcePreview.vue'
import { useWorkspacePresentation } from '../../composables/ui/useWorkspacePresentation'
import WorkspaceSplitShell from '../common/WorkspaceSplitShell.vue'
import CollapsibleSourceCard from '../common/CollapsibleSourceCard.vue'
import { useImageWorkspaceHistory } from '../../composables/workspaces/useImageWorkspaceHistory'
import { useTestVariantBindings } from '../../composables/workspaces/useTestVariantBindings'
import { createColumnOverrideBindings } from '../../composables/workspaces/useColumnVariableOverrides'
import ColumnVariableOverrideControl from '../variable/ColumnVariableOverrideControl.vue'
import { useTestSourcePreview } from '../../composables/workspaces/useTestSourcePreview'

import { computed, inject, nextTick, onMounted, onUnmounted, reactive, ref, watch, toRef, type Ref } from 'vue'
import { NButton, NCard, NFlex, NIcon, NInput, NSpace, NText } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import {
  applyPatchOperationsToText,
  getImageModelSelectionConfigId,
  type ContextMode,
  type ImageInputRef,
  type ImageModelConfig,
  type ImageResult,
  type ImageResultItem,
  type MultiImageGenerationRequest,
  type OptimizationMode,
  type PatchOperation,
  type PromptRecordChain,
  type PromptRecordType,
  type Template,
} from '@prompt-optimizer/core'
import type { AppServices } from '../../types/services'
import { useImageMultiImageSession, type TestPanelVersionValue, type TestVariantId } from '../../stores/session/useImageMultiImageSession'
import { useImageGeneration } from '../../composables/image/useImageGeneration'
import { useImageInputPreparation } from '../../composables/image/useImageInputPreparation'
import { useTemporaryVariables } from '../../composables/variable/useTemporaryVariables'
import { useTestVariableManager } from '../../composables/variable/useTestVariableManager'
import { useVariableAwareInputBridge } from '../../composables/variable/useVariableAwareInputBridge'
import { useSmartVariableValueGeneration } from '../../composables/variable/useSmartVariableValueGeneration'
import { useToast } from '../../composables/ui/useToast'
import { useFullscreen } from '../../composables/ui/useFullscreen'
import { useEvaluationHandler } from '../../composables/prompt/useEvaluationHandler'
import { provideEvaluation } from '../../composables/prompt/useEvaluationContext'
import { useTestSourceAreaFeedback } from '../../composables/prompt/useTestSourceAreaFeedback'
import { useTestVariantSourceFeedback } from '../../composables/prompt/useTestVariantSourceFeedback'
import { useFunctionModelManager } from '../../composables/model'
import { useWorkspaceTextModelSelection } from '../../composables/workspaces/useWorkspaceTextModelSelection'
import { useWorkspaceTemplateSelection } from '../../composables/workspaces/useWorkspaceTemplateSelection'
import { useElementSize } from '@vueuse/core'
import { useLocalPromptPreviewPanel } from '../../composables/prompt/useLocalPromptPreviewPanel'
import { buildPromptExecutionContext, pickUsedVariables } from '../../utils/prompt-variables'
import { useWorkspaceTestBatch } from '../../composables/workspaces/useWorkspaceTestBatch'
import { buildTestPanelVersionOptions, resolveTestPanelVersionSelection } from '../../utils/testPanelVersion'
import { buildMultiImageVariantFingerprint } from '../../utils/multiimage-workspace'
import { downloadImageSource } from '../../utils/image-download'
import { getI18nErrorMessage } from '../../utils/error'
import {
  formatImageBytes,
  imageInputRefToFile,
} from '../../utils/image-compression'
import { estimateImageRequestBytes } from '../../utils/image-batch-budget'
import { withHistorySourceBindingMetadata } from '../../utils/history-source-binding'
import { createImagePromptAnalysisVersion } from '../../utils/imagePromptAnalysis'
import { resolveSourceAssetRef } from '../../utils/source-asset'
import { OptionAccessors } from '../../utils/data-transformer'
import type { VariableManagerHooks } from '../../composables/prompt/useVariableManager'
import PromptPanelUI from '../PromptPanel.vue'
import PromptPreviewPanel from '../PromptPreviewPanel.vue'
import SelectWithConfig from '../SelectWithConfig.vue'
import TextModelSelector from '../TextModelSelector.vue'
import TestSourceLinkedCard from '../TestSourceLinkedCard.vue'
import FullscreenDialog from '../FullscreenDialog.vue'
import AppPreviewImage from '../media/AppPreviewImage.vue'
import MediaHandoffMenu from '../media/MediaHandoffMenu.vue'
import ReferenceImagePicker, { type ReferenceImageItem } from '../media/ReferenceImagePicker.vue'
import { VariableAwareInput } from '../variable-extraction'
import TemporaryVariablesPanel from '../variable/TemporaryVariablesPanel.vue'
import WorkspaceUtilityMenu from '../common/WorkspaceUtilityMenu.vue'
import WorkspaceGardenMenu from '../common/WorkspaceGardenMenu.vue'
import SourceAssetBadge from '../source/SourceAssetBadge.vue'
import VariableValuePreviewDialog from '../variable/VariableValuePreviewDialog.vue'
import TestPanelVersionSelect from '../TestPanelVersionSelect.vue'
import ImageTokenUsage from './ImageTokenUsage.vue'
import SaveTestResultExampleButton from '../SaveTestResultExampleButton.vue'
import SaveTestResultExamplesBatchButton from '../SaveTestResultExamplesBatchButton.vue'
import { EvaluationPanel } from '../evaluation'

const { t } = useI18n()
const toast = useToast()
const { prepareInputRefs: prepareImageInputRefs } = useImageInputPreparation()
const services = inject<Ref<AppServices | null>>('services', ref(null))
const variableManager = inject<VariableManagerHooks | null>('variableManager', null)
const session = useImageMultiImageSession()
const tempVarsManager = useTemporaryVariables()
const { imageModels, isImageModelListReady, loadImageModels, generateMultiImage, validateMultiImageRequest } = useImageGeneration()

interface VariantInputImageInfo {
  width?: number
  height?: number
  mimeType?: string
}

const {
  variableInputData,
  predefinedVariableValues: purePredefinedVariables,
  handleVariableExtracted,
  handleAddMissingVariable,
} = useVariableAwareInputBridge({
  enabled: computed(() => true),
  isReady: computed(() => variableManager?.isReady.value ?? false),
  globalVariables: computed(() => variableManager?.customVariables.value || {}),
  temporaryVariables: tempVarsManager.temporaryVariables,
  allVariables: computed(() => variableManager?.allVariables.value || {}),
  saveGlobalVariable: (name, value) => variableManager?.addVariable(name, value),
  saveTemporaryVariable: (name, value) => tempVarsManager.setVariable(name, value),
  logPrefix: 'ImageMultiImageWorkspace',
})

const optimizing = ref(false)
// Base64 expands binary data by roughly 4/3, so 14 MiB stays below a 20 MiB API payload.
const MULTIIMAGE_MAX_BINARY_BYTES = 14 * 1024 * 1024
const MULTIIMAGE_MAX_REQUEST_BYTES = 20 * 1024 * 1024
const MULTIIMAGE_MAX_DIMENSION = 2048
const OPTIMIZATION_FIRST_TOKEN_TIMEOUT_MS = 90_000
const OPTIMIZATION_TOTAL_TIMEOUT_MS = 180_000
type OptimizationAbortKind = 'cancelled' | 'first-token-timeout' | 'total-timeout' | 'unmounted'
let optimizationController: AbortController | null = null
let optimizationAbortKind: OptimizationAbortKind | null = null
const isAnalyzing = ref(false)
const isIterating = ref(false)
const {
    isCompact, compactInputRows, mobileRegion, testConfigExpanded, optimizeLayoutRef, testLayoutRef,
    rememberOptimizeScroll, rememberTestScroll,
    showOptimization, showOptimizationSection, showTestResult, resetMobileView,
  } = useWorkspacePresentation('image-multiimage')
const splitShellRef = ref<InstanceType<typeof WorkspaceSplitShell> | null>(null)
const testPaneRef = computed(() => splitShellRef.value?.rightPaneRef ?? null)
const promptPanelRef = ref<InstanceType<typeof PromptPanelUI> | null>(null)
const currentChainId = ref('')
const currentVersions = ref<PromptRecordChain['versions']>([])
const currentVersionId = ref('')
const variantRunning = reactive<Record<TestVariantId, boolean>>({ a: false, b: false, c: false, d: false })

const { variantSourceFeedback, pulseVariantSource } =
  useTestVariantSourceFeedback<TestVariantId>(['a', 'b', 'c', 'd'])
const { sourceAreaFeedback, pulseSourceAreaForSelection } =
  useTestSourceAreaFeedback()

const temporaryVariablePanelManager = useTestVariableManager({
  globalVariables: computed(() => variableManager?.customVariables.value || {}),
  predefinedVariables: purePredefinedVariables,
  temporaryVariables: computed(() => tempVarsManager.temporaryVariables.value),
  onVariableChange: (name, value) => tempVarsManager.setVariable(name, value),
  onVariableRemove: (name) => tempVarsManager.deleteVariable(name),
  onVariablesClear: () => tempVarsManager.clearAll(),
  onSaveToGlobal: (name, value) => {
    if (!variableManager || !variableManager.isReady.value) {
      throw new Error('variable manager not ready')
    }
    variableManager.addVariable(name, value)
  },
})

const {
  isGenerating,
  generationResult,
  showPreviewDialog,
  handleGenerateValues,
  confirmBatchApply,
} = useSmartVariableValueGeneration({
  services,
  promptContent: computed(() => optimizedPrompt.value || originalPrompt.value),
  variableNames: computed(() => temporaryVariablePanelManager.sortedVariables.value),
  getVariableValue: (name: string) => temporaryVariablePanelManager.getVariableDisplayValue(name),
  getVariableSource: (name: string) => temporaryVariablePanelManager.getVariableSource(name),
  applyValue: (name: string, value: string) => {
    temporaryVariablePanelManager.handleVariableValueChange(name, value)
  },
})

const historyManager = computed(() => services.value?.historyManager)
const promptService = computed(() => services.value?.promptService)

const originalPrompt = computed<string>({
  get: () => session.originalPrompt || '',
  set: (value) => session.updatePrompt(value || ''),
})

const optimizedPrompt = computed<string>({
  get: () => session.optimizedPrompt || '',
  set: (value) => {
    session.updateOptimizedResult({
      optimizedPrompt: value || '',
      reasoning: session.reasoning || '',
      chainId: session.chainId || '',
      versionId: session.versionId || '',
    })
  },
})

const optimizedReasoning = computed<string>({
  get: () => session.reasoning || '',
  set: (value) => {
    session.updateOptimizedResult({
      optimizedPrompt: session.optimizedPrompt || '',
      reasoning: value || '',
      chainId: session.chainId || '',
      versionId: session.versionId || '',
    })
  },
})

const modelSelection = useWorkspaceTextModelSelection(services, session)
const selectedTextModelKey = modelSelection.selectedTextModelKey
const textModelOptions = modelSelection.textModelOptions
const functionModelManager = useFunctionModelManager(services)

const templateSelection = useWorkspaceTemplateSelection(
  services,
  session,
  'multiimageOptimize',
  'imageIterate',
)
const selectedTemplate = templateSelection.selectedTemplate
const templateOptions = templateSelection.templateOptions
const selectedTemplateId = templateSelection.selectedTemplateId

const evaluationHandler = useEvaluationHandler({
  services,
  analysisOptimizedPrompt: computed(() => optimizedPrompt.value || ''),
  analysisTargetResolver: (defaultTarget) => ({
    ...defaultTarget,
    referencePrompt: (originalPrompt.value || '').trim() || undefined,
  }),
  evaluationModelKey: computed(() => selectedTextModelKey.value || ''),
  resolveEvaluationModelKey: async () => {
    await functionModelManager.initialize()
    return functionModelManager.resolveEvaluationModelKey(selectedTextModelKey.value)
  },
  functionMode: computed(() => 'image'),
  subMode: computed(() => 'multiimage'),
  persistedResults: toRef(session, 'evaluationResults'),
})

provideEvaluation(evaluationHandler.evaluation)

const { evaluation, handleEvaluate: handleEvaluateInternal } = evaluationHandler
const panelProps = evaluationHandler.panelProps

const activeEvaluationStale = computed(() => false)
const activeEvaluationStaleMessage = computed(() => t('evaluation.stale.promptOnly'))
const activeEvaluationDisableEvaluate = computed(() =>
  panelProps.value.currentType === 'prompt-only' &&
  !optimizedPrompt.value.trim(),
)
const activeEvaluationDisableReason = computed(() => '')

const handleAnalyzePrompt = async () => {
  const prompt = originalPrompt.value.trim()
  if (!prompt || isAnalyzing.value) return

  isAnalyzing.value = true
  try {
    const virtualV0 = createImagePromptAnalysisVersion(
      prompt,
      'multiimageOptimize' as PromptRecordType,
    )
    currentChainId.value = ''
    currentVersions.value = [virtualV0]
    currentVersionId.value = virtualV0.id
    session.updateOptimizedResult({
      optimizedPrompt: prompt,
      reasoning: '',
      chainId: '',
      versionId: '',
    })
    evaluation.clearResult('prompt-only')
    evaluation.clearResult('prompt-iterate')
    await nextTick()
    await handleEvaluateInternal('prompt-only')
  } finally {
    isAnalyzing.value = false
  }
}

const handleReEvaluateActive = async () => {
  if (!evaluation.state.activeDetail) return
  await evaluationHandler.handleReEvaluate()
}

const handleEvaluateActiveWithFeedback = async (payload: { feedback: string }) => {
  if (!evaluation.state.activeDetail) return
  await evaluationHandler.handleEvaluateActiveWithFeedback(payload.feedback)
}

const handleClearEvaluation = () => {
  evaluation.closePanel()
  evaluation.clearAllResults()
}

const handleApplyImprovement = evaluationHandler.createApplyImprovementHandler(promptPanelRef)

const handleApplyPatch = (payload: { operation: PatchOperation }) => {
  if (!payload.operation) return
  const current = optimizedPrompt.value || ''
  const result = applyPatchOperationsToText(current, payload.operation)
  if (!result.ok) {
    toast.warning(t('toast.warning.patchApplyFailed'))
    return
  }
  optimizedPrompt.value = result.text
  toast.success(t('evaluation.diagnose.applyFix'))
}

const selectedIterateTemplate = computed<Template | null>({
  get: () => templateSelection.selectedIterateTemplate.value,
  set: (template) => {
    templateSelection.selectedIterateTemplateId.value = template?.id ?? ''
    templateSelection.selectedIterateTemplate.value = template ?? null
  },
})

const optimizationMode = 'user' as OptimizationMode
const advancedModeEnabled = false

const selectedTemplateIdForSelect = computed<string>({
  get() {
    const id = selectedTemplateId.value || ''
    if (!id) return ''
    const existsInList = (templateOptions.value || []).some((opt) => opt.value === id)
    return existsInList ? id : ''
  },
  set(id: string) {
    selectedTemplateId.value = id || ''
  },
})

const promptSummary = computed(() => {
  if (!originalPrompt.value) return ''
  return originalPrompt.value.length > 50
    ? `${originalPrompt.value.slice(0, 50)}...`
    : originalPrompt.value
})

const isInputPanelCollapsed = ref(false)
const compactAutoFolded = ref(!!optimizedPrompt.value)
const sourceCollapsed = computed({
  get: () => isInputPanelCollapsed.value || (isCompact.value && compactAutoFolded.value),
  set: (collapsed: boolean) => {
    isInputPanelCollapsed.value = collapsed
    if (!collapsed) compactAutoFolded.value = false
  },
})
watch(optimizedPrompt, value => { if (!value && !optimizing.value) compactAutoFolded.value = false })

const { isFullscreen, fullscreenValue, openFullscreen } = useFullscreen(
  computed(() => originalPrompt.value),
  (value) => {
    originalPrompt.value = value
  },
)

const variantResults = computed(() => session.testVariantResults as Record<TestVariantId, ImageResult | null>)
const variantLastRunFingerprint = computed(() => session.testVariantLastRunFingerprint as Record<TestVariantId, string>)
void variantLastRunFingerprint.value

const imageModelOptions = computed(() =>
  imageModels.value.map((config) => ({
    label: `${config.name} (${config.provider?.name || config.providerId})`,
    primary: config.name,
    secondary: [
      config.provider?.name || config.providerId || 'Unknown',
      config.model?.name || config.modelId || '',
    ]
      .filter(Boolean)
      .join(' · '),
    value: config.id,
    raw: config,
    supportsMultiImage: !!config.model?.capabilities?.multiImage,
  })),
)

const mergedGenerationVariables = computed<Record<string, string>>(() => ({
  ...(variableManager?.customVariables.value || {}),
  ...tempVarsManager.temporaryVariables.value,
}))

const previewContextMode = computed<ContextMode>(() => 'user')
const runtimePredefinedVariablesForPreview = computed<Record<string, string>>(() => {
  const current = (optimizedPrompt.value || '').trim()
  return {
    originalPrompt: (originalPrompt.value || '').trim(),
    lastOptimizedPrompt: (optimizedPrompt.value || '').trim(),
    currentPrompt: current,
    userQuestion: current,
  }
})

const previewVariables = computed<Record<string, string>>(() => ({
  ...mergedGenerationVariables.value,
  ...runtimePredefinedVariablesForPreview.value,
}))

const {
  show: showPromptPreview,
  renderPhase: previewRenderPhase,
  previewContent,
  missingVariables,
  hasMissingVariables,
  variableStats,
  open: openPromptPreview,
} = useLocalPromptPreviewPanel(previewVariables, previewContextMode)

const handleOpenPromptPreview = () => {
  openPromptPreview(optimizedPrompt.value || '', { renderPhase: 'test' })
}

const canOptimize = computed(() =>
  session.inputImages.length >= 2 &&
  !!originalPrompt.value.trim() &&
  !!selectedTextModelKey.value.trim() &&
  !!selectedTemplate.value,
)
const imageInputHint = computed(() => {
  if (session.inputImages.length >= 2) {
    return t(isCompact.value ? 'workspace.imageOrderHint' : 'imageWorkspace.input.multiImageHint')
  }
  if (session.inputImages.length === 1) {
    return t('imageWorkspace.input.multiImageMinHint')
  }
  return t('imageWorkspace.input.multiImageReadyHint')
})
const estimatedImageRequestBytes = computed(() => estimateImageRequestBytes(session.inputImages))
const imageRequestSizeHint = computed(() => {
  const key = estimatedImageRequestBytes.value > MULTIIMAGE_MAX_REQUEST_BYTES
    ? 'imageWorkspace.input.requestSizeWillCompress'
    : 'imageWorkspace.input.requestSize'
  return t(key, {
    count: session.inputImages.length,
    size: formatImageBytes(estimatedImageRequestBytes.value),
    limit: formatImageBytes(MULTIIMAGE_MAX_REQUEST_BYTES),
  })
})

const {
  testColumnCountModel, activeVariantIds, variantVersionModels, variantModelKeyModels,
  allVariantIds: ALL_VARIANT_IDS,
} = useTestVariantBindings({
  getVariants: () => session.testVariants,
  getCount: () => session.layout.testColumnCount,
  setVariant: (id, patch) => session.updateTestVariant(id, patch),
  setCount: count => session.setTestColumnCount(count),
  originalVersionFallback: 'workspace',
})
const useStackedVariantControls = computed(() => activeVariantIds.value.length >= 2)
const { width: testPaneWidth } = useElementSize(testPaneRef)
const canUseFourColumns = computed(() => isCompact.value || testPaneWidth.value >= 1000)
watch(
  canUseFourColumns,
  (ok) => {
    if (!ok && testColumnCountModel.value === 4) {
      testColumnCountModel.value = 3
    }
  },
  { immediate: true },
)
const testGridTemplateColumns = computed(() => `repeat(${testColumnCountModel.value}, minmax(0, 1fr))`)
const isAnyVariantRunning = computed(() => activeVariantIds.value.some((id) => variantRunning[id]))

const getVariantLabel = (id: TestVariantId) => ({ a: 'A', b: 'B', c: 'C', d: 'D' }[id])
// 可批量保存为示例的测试列：与单列保存按钮的可用条件保持一致
const saveExampleReadyVariantIds = computed(() =>
  activeVariantIds.value.filter((id) => hasVariantResult(id) && !variantRunning[id])
)

const handleVariantVersionChange = (id: TestVariantId, value: string | number) => {
  const selection = value as TestPanelVersionValue
  variantVersionModels[id].value = selection
  activateVariantSource(id)
}

const activateVariantSource = (id: TestVariantId) => {
  const selection = variantVersionModels[id].value
  const resolved = resolvePromptForSelection(selection)
  pulseVariantSource(id, 'change')
  pulseSourceAreaForSelection(selection, resolved.resolvedVersion, 'change')
}

const imageModelConfigMap = computed(() => {
  const map = new Map<string, ImageModelConfig>()
  for (const config of imageModels.value) {
    map.set(config.id, config)
  }
  return map
})

const getVariantModelConfig = (id: TestVariantId) => {
  const modelKey = (variantModelKeyModels[id].value || '').trim()
  return modelKey ? imageModelConfigMap.value.get(getImageModelSelectionConfigId(modelKey)) ?? null : null
}

const getVariantModelSupportState = (id: TestVariantId) => {
  const config = getVariantModelConfig(id)
  if (!config) {
    return { supported: true, message: '' }
  }

  return config.model?.capabilities?.multiImage
    ? {
        supported: true,
        message: '',
      }
    : {
        supported: false,
        message: t('imageWorkspace.generation.multiImageUnsupported'),
      }
}

const isVariantModelUnsupported = (id: TestVariantId) =>
  !!(variantModelKeyModels[id].value || '').trim() && !getVariantModelSupportState(id).supported

const shouldShowVariantModelWarning = (id: TestVariantId) => isVariantModelUnsupported(id)

const getVariantRunTooltip = (id: TestVariantId) => {
  const supportState = getVariantModelSupportState(id)
  if (!supportState.supported) {
    return supportState.message
  }
  return t('test.layout.runThisColumn')
}

const getVariantVersionTestId = (id: TestVariantId) => {
  if (id === 'a') return 'image-multiimage-test-original-version-select'
  if (id === 'b') return 'image-multiimage-test-optimized-version-select'
  return `image-multiimage-test-variant-${id}-version-select`
}

const getVariantModelTestId = (id: TestVariantId) => {
  if (id === 'a') return 'image-multiimage-test-original-model-select'
  if (id === 'b') return 'image-multiimage-test-optimized-model-select'
  return `image-multiimage-test-variant-${id}-model-select`
}

const getVariantRunTestId = (id: TestVariantId) => `image-multiimage-test-run-${id}`

const getVariantImageTestId = (id: TestVariantId) => {
  if (id === 'a') return 'image-multiimage-original-image'
  if (id === 'b') return 'image-multiimage-optimized-image'
  return `image-multiimage-variant-${id}-image`
}

const toPositiveNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return value
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value)
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed
    }
  }
  return undefined
}

const hasInputImageInfo = (value: VariantInputImageInfo | null): value is VariantInputImageInfo =>
  !!value && Object.keys(value).length > 0

const getVariantResult = (id: TestVariantId) => variantResults.value[id]
const getVariantInputImagesInfo = (id: TestVariantId): VariantInputImageInfo[] => {
  const metadata = getVariantResult(id)?.metadata
  const rawInfo = metadata?.inputImagesInfo
  if (!Array.isArray(rawInfo)) return []

  const infos: VariantInputImageInfo[] = []
  for (const item of rawInfo) {
    if (!item || typeof item !== 'object') continue
    const record = item as Record<string, unknown>
    const width = toPositiveNumber(record.width)
    const height = toPositiveNumber(record.height)
    const mimeType =
      typeof record.mimeType === 'string' && record.mimeType.trim()
        ? record.mimeType
        : undefined

    if (width == null && height == null && !mimeType) {
      continue
    }

    infos.push({
      width,
      height,
      mimeType,
    })
  }

  return infos
}

const getTestPanelVersionLabels = () => ({
    workspace: t('test.layout.workspace'),
    previous: t('test.layout.previous'),
    original: t('test.layout.original'),
})

const versionOptions = computed(() =>
  buildTestPanelVersionOptions(currentVersions.value || [], getTestPanelVersionLabels(), {
    currentVersionId: currentVersionId.value,
    workspacePrompt: session.optimizedPrompt || '',
    originalPrompt: session.originalPrompt || '',
  }),
)

watch(
  () => imageModelOptions.value,
  (options) => {
    if (!isImageModelListReady.value) return
    const validKeys = new Set(options.map((item) => item.value))
    const seed = options.find((item) => item.supportsMultiImage)?.value || options[0]?.value || ''
    for (const id of ALL_VARIANT_IDS) {
      const current = variantModelKeyModels[id].value
      if (!current || !validKeys.has(getImageModelSelectionConfigId(current))) {
        session.updateTestVariant(id, { modelKey: seed })
      }
    }
  },
  { immediate: true },
)

let sessionSaveChain: Promise<boolean | void> = Promise.resolve()
const queueSessionSave = () => {
  sessionSaveChain = sessionSaveChain.then(() => session.saveSession()).catch((error) => {
    console.error('[ImageMultiImageWorkspace] Failed to persist image session:', error)
  })
  return sessionSaveChain
}

const { handleSaveLocalEdit, applyCommittedChain } = useImageWorkspaceHistory({
  workspaceName: 'ImageMultiImageWorkspace',
  historyManager: () => historyManager.value,
  currentChainId,
  currentVersions,
  currentVersionId,
  session,
  recordType: 'multiimageOptimize',
  createRecordId: () => createRecordId(),
  getOptimizedPrompt: () => optimizedPrompt.value || '',
  getLocalEdit: () => ({
    originalPrompt: originalPrompt.value,
    modelKey: selectedTextModelKey.value,
    iterateTemplateId: selectedIterateTemplate.value?.id,
    optimizeTemplateId: selectedTemplate.value?.id,
    metadata: withHistorySourceBindingMetadata({
      optimizationMode: 'user' as OptimizationMode,
      functionMode: 'image',
      localEdit: true,
      localEditSource: 'manual',
      imageModelKey: session.selectedImageModelKey,
      inputImageCount: session.inputImages.length,
      compareMode: session.isCompareMode,
    }, session),
  }),
  notifyHistoryRefresh: () => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('prompt-optimizer:history-refresh'))
    }
  },
  toast,
  t,
})

watch(
  () => session.layout,
  () => {
    queueSessionSave()
  },
  { deep: true },
)

const toDataUrl = (item: Pick<ImageInputRef, 'b64' | 'mimeType'>) => `data:${item.mimeType || 'image/png'};base64,${item.b64}`

const referenceItems = computed<ReferenceImageItem[]>(() =>
  session.inputImages.map((item, index) => ({
    id: item.id,
    src: toDataUrl(item),
    label: t('imageWorkspace.input.imageLabel', { index: index + 1 }),
    alt: t('imageWorkspace.input.imageAlt', { index: index + 1 }),
    removeAriaLabel: t('imageWorkspace.input.removeImageAriaLabel', { index: index + 1 }),
  })),
)

const handleFilesSelected = async (files: File[]) => {
  if (files.length === 0) return
  const payloads = await prepareImageInputRefs(files)
  if (!payloads) return
  for (const payload of payloads) {
    await session.addInputImage(payload)
  }
  await session.saveSession()
}

const removeImage = async (id: string) => {
  session.removeInputImage(id)
  await session.saveSession()
}

const reorderImages = async (fromIndex: number, toIndex: number) => {
  if (fromIndex === toIndex) return
  if (fromIndex < 0 || toIndex < 0) return
  if (fromIndex >= session.inputImages.length || toIndex >= session.inputImages.length) return
  session.reorderInputImages(fromIndex, toIndex)
  await session.saveSession()
}

const handleOriginalPromptInput = (value: string) => {
  originalPrompt.value = value
}

const getImageDimensionsFromSource = (src: string): Promise<{ width: number; height: number }> =>
  new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => {
      resolve({
        width: image.naturalWidth,
        height: image.naturalHeight,
      })
    }
    image.onerror = () => reject(new Error('Failed to resolve image dimensions'))
    image.src = src
  })

const createVariantInputImagesInfo = async (
  inputImages: MultiImageGenerationRequest['inputImages'],
): Promise<VariantInputImageInfo[]> => {
  const infos = await Promise.all(
    inputImages.map(async (inputImage) => {
      const mimeType = inputImage.mimeType || 'image/png'
      try {
        const { width, height } = await getImageDimensionsFromSource(
          `data:${mimeType};base64,${inputImage.b64}`,
        )
        return { width, height, mimeType }
      } catch (error) {
        console.warn(
          '[ImageMultiImageWorkspace] Failed to resolve input image metadata for variant result:',
          error,
        )
        return mimeType ? { mimeType } : null
      }
    }),
  )

  const normalized: VariantInputImageInfo[] = []
  for (const item of infos) {
    if (item && hasInputImageInfo(item)) {
      normalized.push(item)
    }
  }
  return normalized
}

const withVariantInputImagesInfo = (
  result: ImageResult,
  inputImagesInfo: VariantInputImageInfo[],
): ImageResult => {
  if (inputImagesInfo.length === 0) {
    return result
  }

  return {
    ...result,
    metadata: {
      ...(result.metadata || {}),
      inputImagesInfo,
    } as NonNullable<ImageResult['metadata']>,
  }
}

const createRecordId = () => {
  const maybeCrypto = globalThis.crypto as { randomUUID?: () => string } | undefined
  return maybeCrypto?.randomUUID ? maybeCrypto.randomUUID() : `multiimage-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

const createHistoryRecord = async () => {
  if (!selectedTemplate.value || !historyManager.value) return

  const chain = await historyManager.value.createNewChain({
    id: createRecordId(),
    originalPrompt: originalPrompt.value,
    optimizedPrompt: optimizedPrompt.value,
    type: 'multiimageOptimize' as PromptRecordType,
    modelKey: selectedTextModelKey.value,
    templateId: selectedTemplate.value.id,
    timestamp: Date.now(),
    metadata: withHistorySourceBindingMetadata({
      optimizationMode: 'user' as OptimizationMode,
      functionMode: 'image',
      imageModelKey: session.selectedImageModelKey,
      inputImageCount: session.inputImages.length,
      compareMode: session.isCompareMode,
    }, session),
  })

  currentChainId.value = chain.chainId
  await applyCommittedChain(chain, {
    optimizedPrompt: optimizedPrompt.value,
    reasoning: optimizedReasoning.value,
  }, 'optimization commit')
}

const optimizePrompt = async () => {
  if (optimizing.value || !promptService.value || !selectedTemplate.value) return

  const controller = new AbortController()
  optimizationController = controller
  optimizing.value = true
  optimizationAbortKind = null

  try {
    const inputImages = [...session.inputImages]
    const currentFiles = inputImages.map((image, index) => imageInputRefToFile(image, index))
    const preparedPayloads = await prepareImageInputRefs(currentFiles, {
      maxDimension: MULTIIMAGE_MAX_DIMENSION,
      maxTotalBytes: MULTIIMAGE_MAX_BINARY_BYTES,
    }, false)
    controller.signal.throwIfAborted()
    const currentImages = session.inputImages
    if (!preparedPayloads || currentImages.length !== inputImages.length || inputImages.some((image, index) => {
      const current = currentImages[index]
      return image.id !== current.id || image.b64 !== current.b64 || image.mimeType !== current.mimeType
    })) return
    const imagesChanged = preparedPayloads.some((image, index) =>
      image.b64 !== inputImages[index].b64 || image.mimeType !== inputImages[index].mimeType,
    )
    if (imagesChanged) {
      toast.success(t('imageWorkspace.upload.batchBudgetApplied', {
        size: formatImageBytes(estimateImageRequestBytes(preparedPayloads)),
      }))
    }

    const abortWithKind = (kind: OptimizationAbortKind) => {
      if (controller.signal.aborted) return
      optimizationAbortKind = kind
      controller.abort(new DOMException(kind, 'AbortError'))
    }
    const firstTokenTimer = setTimeout(
      () => abortWithKind('first-token-timeout'),
      OPTIMIZATION_FIRST_TOKEN_TIMEOUT_MS,
    )
    const totalTimer = setTimeout(
      () => abortWithKind('total-timeout'),
      OPTIMIZATION_TOTAL_TIMEOUT_MS,
    )
    let content = ''
    let reasoning = ''
    const appendOutput = (text: string, thought = '') => {
      if (controller.signal.aborted || (!text && !thought)) return
      if (!content && !reasoning) clearTimeout(firstTokenTimer)
      content += text
      reasoning += thought
      session.updateOptimizedResult({
        optimizedPrompt: content, reasoning, chainId: session.chainId, versionId: session.versionId,
      })
    }

    const request = {
      optimizationMode: 'user' as OptimizationMode,
      targetPrompt: originalPrompt.value,
      templateId: selectedTemplate.value.id,
      modelKey: selectedTextModelKey.value,
      inputImages: preparedPayloads,
    }

    try {
      await promptService.value.optimizePromptStream(request, {
        signal: controller.signal,
        onToken: (token) => appendOutput(token),
        onReasoningToken: (token) => appendOutput('', token),
        onComplete: async (response) => {
          if (controller.signal.aborted) return
          if (response) appendOutput(content ? '' : response.content, reasoning ? '' : response.reasoning)
          if (!content) return
          clearTimeout(totalTimer)
          try {
            await createHistoryRecord()
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('prompt-optimizer:history-refresh'))
            }
          } catch (error) {
            console.error('[ImageMultiImageWorkspace] Failed to persist optimization history:', error)
            toast.warning(t('toast.warning.saveHistoryFailed'))
          }
        },
        onError: (error: Error) => {
          throw error
        },
      })
    } finally {
      clearTimeout(firstTokenTimer)
      clearTimeout(totalTimer)
    }

    controller.signal.throwIfAborted()
    if (!content) {
      toast.error(t('toast.error.optimizeFailed'))
      return
    }
    await session.saveSession()
    toast.success(t('toast.success.optimizeSuccess'))
  } catch (error) {
    console.error('[ImageMultiImageWorkspace] optimize failed:', error)
    if (optimizationAbortKind === 'cancelled') {
      toast.warning(t('imageWorkspace.input.optimizationCancelled'))
    } else if (optimizationAbortKind === 'first-token-timeout') {
      toast.error(t('imageWorkspace.input.firstTokenTimeout'))
    } else if (optimizationAbortKind === 'total-timeout') {
      toast.error(t('imageWorkspace.input.totalTimeout'))
    } else if (optimizationAbortKind !== 'unmounted') {
      toast.error(getI18nErrorMessage(error, t('toast.error.optimizeFailed')))
    }
  } finally {
    optimizationController = null
    optimizationAbortKind = null
    optimizing.value = false
  }
}

const cancelOptimization = () => {
  if (!optimizationController || optimizationController.signal.aborted) return
  optimizationAbortKind = 'cancelled'
  optimizationController.abort(new DOMException('cancelled', 'AbortError'))
}

const handleIteratePrompt = async (payload: {
  originalPrompt: string
  optimizedPrompt: string
  iterateInput: string
}) => {
  if (!selectedIterateTemplate.value || !promptService.value) {
    console.error('[ImageMultiImageWorkspace] Missing iterate dependencies')
    return
  }

  isIterating.value = true
  const previousOptimizedPrompt = optimizedPrompt.value

  optimizedPrompt.value = ''
  optimizedReasoning.value = ''

  try {
    await promptService.value.iteratePromptStream(
      payload.originalPrompt,
      payload.optimizedPrompt,
      payload.iterateInput,
      selectedTextModelKey.value,
      {
        onToken: (token) => {
          optimizedPrompt.value = `${optimizedPrompt.value}${token}`
        },
        onReasoningToken: (token) => {
          optimizedReasoning.value = `${optimizedReasoning.value}${token}`
        },
        onComplete: async () => {
          try {
            if (historyManager.value && currentChainId.value) {
              const updatedChain = await historyManager.value.addIteration({
                chainId: currentChainId.value,
                originalPrompt: payload.originalPrompt,
                optimizedPrompt: optimizedPrompt.value,
                iterationNote: payload.iterateInput,
                modelKey: selectedTextModelKey.value,
                templateId: selectedIterateTemplate.value!.id,
                metadata: withHistorySourceBindingMetadata({
                  optimizationMode: 'user' as OptimizationMode,
                  functionMode: 'image',
                  imageModelKey: session.selectedImageModelKey,
                  inputImageCount: session.inputImages.length,
                  compareMode: session.isCompareMode,
                }, session),
              })
              currentChainId.value = updatedChain.chainId
              await applyCommittedChain(updatedChain, {
                optimizedPrompt: optimizedPrompt.value,
                reasoning: optimizedReasoning.value,
              }, 'iteration commit')
            } else {
              await createHistoryRecord()
            }

            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('prompt-optimizer:history-refresh'))
            }
            toast.success(t('toast.success.iterateComplete'))
          } catch (error) {
            console.error('[ImageMultiImageWorkspace] Failed to persist iteration:', error)
            toast.warning(t('toast.error.iterateCompleteButHistoryFailed'))
          }
        },
        onError: (error: Error) => {
          throw error
        },
      },
      selectedIterateTemplate.value.id,
    )
  } catch (error) {
    toast.error(getI18nErrorMessage(error, t('toast.error.iterateFailed')))
    optimizedPrompt.value = previousOptimizedPrompt
  } finally {
    isIterating.value = false
  }
}

const handleSwitchVersion = async (version: PromptRecordChain['versions'][number]) => {
  optimizedPrompt.value = version.optimizedPrompt || ''
  currentVersionId.value = version.id
  session.updateOptimizedResult({
    optimizedPrompt: version.optimizedPrompt || '',
    reasoning: optimizedReasoning.value || '',
    chainId: currentChainId.value || session.chainId || '',
    versionId: version.id || '',
  })
  await nextTick()
}


const buildRuntimePredefinedVariables = (resolved: { text: string }): Record<string, string> => {
  const current = (resolved.text || '').trim()
  return {
    originalPrompt: (originalPrompt.value || '').trim(),
    lastOptimizedPrompt: (optimizedPrompt.value || '').trim(),
    currentPrompt: current,
    userQuestion: current,
  }
}

const resolvePromptForSelection = (selection: TestPanelVersionValue) =>
  resolveTestPanelVersionSelection({
    selection,
    versions: currentVersions.value || [],
    currentVersionId: currentVersionId.value,
    workspacePrompt: session.optimizedPrompt || '',
    originalPrompt: session.originalPrompt || '',
  })


const getVariantRequest = (id: TestVariantId) => {
  const modelKey = (variantModelKeyModels[id].value || '').trim()
  if (!modelKey) {
    toast.error(t('imageWorkspace.generation.missingRequiredFields'))
    return null
  }
  const supportState = getVariantModelSupportState(id)
  if (!supportState.supported) {
    toast.error(supportState.message)
    return null
  }
  const resolved = resolvePromptForSelection(variantVersionModels[id].value)
  if (!resolved.text?.trim()) {
    toast.error(t('imageWorkspace.generation.missingRequiredFields'))
    pulseVariantSource(id, 'error')
    pulseSourceAreaForSelection(variantVersionModels[id].value, resolved.resolvedVersion, 'error')
    return null
  }
  const varsForRequest = {
    ...colOverrides.getEffectiveVariables(id),
    ...buildRuntimePredefinedVariables(resolved),
  }
  const ctx = buildPromptExecutionContext(resolved.text, varsForRequest)
  if (ctx.forbiddenTemplateSyntax.length > 0) {
    toast.error(t('imageWorkspace.generation.forbiddenTemplateSyntax'))
    return null
  }
  if (ctx.missingVariables.length > 0) {
    toast.error(t('imageWorkspace.generation.missingVariables', { vars: ctx.missingVariables.join(', ') }))
    return null
  }
  if (!ctx.renderedContent.trim()) {
    toast.error(t('imageWorkspace.generation.missingRequiredFields'))
    return null
  }
  if (session.inputImages.length < 2) {
    toast.error(t('imageWorkspace.generation.missingRequiredFields'))
    return null
  }
  return {
    prompt: ctx.renderedContent,
    configId: modelKey,
    inputImages: session.inputImages.map(({ b64, mimeType }) => ({ b64, mimeType })),
    count: 1,
    paramOverrides: { outputMimeType: 'image/png' },
  }
}

const colOverrides = createColumnOverrideBindings<TestVariantId>({
  getVariants: () => session.testVariants,
  setOverrides: (id, variableOverrides) => { session.updateTestVariant(id, { variableOverrides }); queueSessionSave() },
  getSharedVariables: () => mergedGenerationVariables.value,
  getPromptText: (id) => resolvePromptForSelection(variantVersionModels[id].value).text || '',
})
const getVariantFingerprint = (id: TestVariantId) =>
  buildMultiImageVariantFingerprint({
    selection: variantVersionModels[id].value,
    resolvedVersion: resolvePromptForSelection(variantVersionModels[id].value).resolvedVersion,
    modelKey: (variantModelKeyModels[id].value || '').trim(),
    prompt: resolvePromptForSelection(variantVersionModels[id].value).text || '',
    variables: {
      ...colOverrides.getEffectiveVariables(id),
      ...buildRuntimePredefinedVariables(resolvePromptForSelection(variantVersionModels[id].value)),
    },
    inputImages: session.inputImages.map(({ b64, mimeType }) => ({ b64, mimeType })),
  })

const runVariant = async (
  id: TestVariantId,
  opts?: {
    silentSuccess?: boolean
    silentError?: boolean
    persist?: boolean
  },
): Promise<boolean> => {
  if (variantRunning[id]) return false
  const request = getVariantRequest(id)
  if (!request) return false
    const runFingerprint = getVariantFingerprint(id)
    const runVersion = variantVersionModels[id].value
    const resolvedPromptText = resolvePromptForSelection(runVersion).text
    const usedParameters = pickUsedVariables([resolvedPromptText], colOverrides.getEffectiveVariables(id))
    const runInputImageRefs = session.inputImages
      .map((image) => image.assetId?.trim())
      .filter((assetId): assetId is string => Boolean(assetId))
      .map((assetId) => ({ kind: 'asset' as const, assetId }))

  variantRunning[id] = true
  try {
    try {
      await validateMultiImageRequest(request)
    } catch (error) {
      if (!opts?.silentError) {
        toast.error(getI18nErrorMessage(error, t('imageWorkspace.generation.validationFailed')))
      }
      return false
    }

    showTestResult(id, !!opts?.silentSuccess)
    const result = await generateMultiImage(request)
    const usedModel = imageModels.value.find(model => model.id === getImageModelSelectionConfigId(request.configId))
    result.metadata = {
      providerId: usedModel?.providerId || '', modelId: usedModel?.modelId || '', configId: request.configId,
      ...result.metadata, prompt: request.prompt,
      runSnapshot: {
        prompt: resolvedPromptText,
        modelKey: request.configId,
        version: runVersion,
        input: {
          ...(usedParameters ? { parameters: usedParameters } : {}),
          ...(runInputImageRefs.length > 0 ? { images: runInputImageRefs } : {}),
        },
      },
    }
    const inputImagesInfo = await createVariantInputImagesInfo(request.inputImages)
    session.updateTestVariantResult(id, withVariantInputImagesInfo(result, inputImagesInfo))
    session.setTestVariantLastRunFingerprint(id, runFingerprint)

    if (!opts?.silentSuccess) {
      toast.success(t('imageWorkspace.generation.generationCompleted'))
    }
    return true
  } catch (error) {
    if (!opts?.silentError) {
      toast.error(getI18nErrorMessage(error, t('imageWorkspace.generation.generateFailed')))
    }
    return false
  } finally {
    variantRunning[id] = false
    if (opts?.persist !== false) {
      queueSessionSave()
    }
  }
}

const runAllVariants = useWorkspaceTestBatch({
  isRunning: () => isAnyVariantRunning.value,
  getIds: () => activeVariantIds.value,
  validate: getVariantRequest,
  prepare: () => {
    return {
      run: async (id) =>
        runVariant(id, { silentSuccess: true, silentError: true, persist: false }),
      complete: (results) => {
        queueSessionSave()

        if (results.every(Boolean)) {
          toast.success(t('imageWorkspace.generation.generationCompleted'))
        } else {
          toast.error(t('imageWorkspace.generation.generateFailed'))
        }
      },
    }
  },
})

const hasVariantResult = (id: TestVariantId) => Boolean(getVariantResult(id)?.images?.length || getVariantResult(id)?.text)
const getImageSrc = (imageItem: ImageResultItem | null | undefined) => imageItem?.url || (imageItem?.b64 ? `data:${imageItem.mimeType || 'image/png'};base64,${imageItem.b64}` : '')

const downloadImageFromResult = async (imageItem: ImageResultItem | null | undefined) => {
  if (!imageItem) return
  const downloaded = await downloadImageSource(getImageSrc(imageItem), { mimeType: imageItem.mimeType ?? null })
  if (!downloaded) toast.error(t('imageWorkspace.results.downloadFailed'))
}

const copyImageText = async (text: string) => {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(t('imageWorkspace.results.copySuccess'))
  } catch (error) {
    console.error('[ImageMultiImageWorkspace] Failed to copy text:', error)
    toast.error(t('imageWorkspace.results.copyError'))
  }
}

type TemplateEntryType = Template['metadata']['templateType']

const appOpenTemplateManager = inject<((type?: TemplateEntryType) => void) | null>('openTemplateManager', null)
const appOpenModelManager = inject<((tab?: 'text' | 'image' | 'function') => void) | null>('openModelManager', null)
const appHandleSaveFavorite = inject<((data: { content: string; originalContent?: string }) => void) | null>('handleSaveFavorite', null)

const onOpenTemplateManager = (type: TemplateEntryType) => {
  const target: TemplateEntryType =
    type === 'iterate' || type === 'contextIterate' ? 'imageIterate' : type
  appOpenTemplateManager?.(target)
}

const handleSaveFavorite = (data: { content: string; originalContent?: string }) => {
  if (appHandleSaveFavorite) {
    appHandleSaveFavorite(data)
  } else {
    console.warn('[ImageMultiImageWorkspace] handleSaveFavorite not available from App.vue')
  }
}

const handleClearContent = () => {
    resetMobileView()
  currentChainId.value = ''
  currentVersions.value = []
  currentVersionId.value = ''
  session.clearContent()
}

watch(
  () => [session.chainId, session.versionId, session.optimizedPrompt] as const,
  ([chainId, versionId, optimized]) => {
    if (chainId || versionId || optimized) return
    currentChainId.value = ''
    currentVersions.value = []
    currentVersionId.value = ''
  },
)

const handleRestoreFavorite = (event: Event) => {
  if (!(event instanceof CustomEvent)) return
  const detail = event.detail as { content?: string; imageSubMode?: string; metadata?: Record<string, unknown> }
  if (detail.imageSubMode !== 'multiimage') return
  currentChainId.value = ''
  currentVersions.value = []
  currentVersionId.value = ''
  session.replaceInputImages([])
  session.updatePrompt(detail.content || '')
  session.updateOptimizedResult({ optimizedPrompt: '', reasoning: '', chainId: '', versionId: '' })
  session.updateOriginalImageResult(null)
  session.updateOptimizedImageResult(null)
  if (typeof detail.metadata?.templateId === 'string') session.updateTemplate(detail.metadata.templateId)
  if (typeof detail.metadata?.modelKey === 'string') session.updateTextModel(detail.metadata.modelKey)
}

const handleRestoreHistory = (event: Event) => {
  if (!(event instanceof CustomEvent)) return
  const detail = event.detail as { imageMode?: string; versions?: unknown; currentVersionId?: unknown; originalPrompt?: unknown; optimizedPrompt?: unknown; chainId?: unknown; templateId?: unknown }
  if (detail.imageMode !== 'multiimage') return
  const versions = Array.isArray(detail.versions) ? (detail.versions as PromptRecordChain['versions']) : []
  const requestedVersionId = typeof detail.currentVersionId === 'string' ? detail.currentVersionId : ''
  const record = (requestedVersionId && versions.find((version) => version.id === requestedVersionId)) || versions[versions.length - 1] || null
  currentChainId.value = typeof detail.chainId === 'string' ? detail.chainId : ''
  currentVersions.value = versions
  currentVersionId.value = record?.id || requestedVersionId || ''
  session.replaceInputImages([])
  session.updatePrompt(record?.originalPrompt || (typeof detail.originalPrompt === 'string' ? detail.originalPrompt : ''))
  session.updateOptimizedResult({
    optimizedPrompt: record?.optimizedPrompt || (typeof detail.optimizedPrompt === 'string' ? detail.optimizedPrompt : ''),
    reasoning: '',
    chainId: currentChainId.value,
    versionId: currentVersionId.value,
  })
  session.updateOriginalImageResult(null)
  session.updateOptimizedImageResult(null)
  if (record?.modelKey) session.updateTextModel(record.modelKey)
  if (record?.templateId) session.updateTemplate(record.templateId)
  else if (typeof detail.templateId === 'string') session.updateTemplate(detail.templateId)
}

// Register restore listeners immediately to avoid missing events during mode switching.
if (typeof window !== 'undefined') {
  window.addEventListener('image-workspace-restore-favorite', handleRestoreFavorite as EventListener)
  window.addEventListener('image-workspace-restore', handleRestoreHistory as EventListener)
}

const initialize = async () => {
  try {
    await modelSelection.refreshTextModels()
    await loadImageModels()
    await templateSelection.refreshOptimizeTemplates()
    await templateSelection.refreshIterateTemplates()
  } catch (error) {
    console.error('[ImageMultiImageWorkspace] Failed to initialize:', error)
  }
}

const refreshIterateHandler = async () => {
  await templateSelection.refreshIterateTemplates()
  promptPanelRef.value?.refreshIterateTemplateSelect?.()
}

const refreshTextModelsHandler = async () => {
  try {
    await modelSelection.refreshTextModels()
  } catch (error) {
    console.warn('[ImageMultiImageWorkspace] Failed to refresh text models after manager close:', error)
  }
}

const refreshImageModelsHandler = async () => {
  try {
    await loadImageModels()
  } catch (error) {
    console.warn('[ImageMultiImageWorkspace] Failed to refresh image models after manager close:', error)
  }
}

const refreshTemplatesHandler = async () => {
  try {
    await templateSelection.refreshOptimizeTemplates()
    await templateSelection.refreshIterateTemplates()
    await nextTick()
    promptPanelRef.value?.refreshIterateTemplateSelect?.()
  } catch (error) {
    console.warn('[ImageMultiImageWorkspace] Failed to refresh template list after manager close:', error)
  }
}

const handleTemplateSelectFocus = async () => {
  await refreshTemplatesHandler()
}

const handleTextModelSelectFocus = async () => {
  await refreshTextModelsHandler()
}

onMounted(async () => {
  await initialize()

  if (typeof window !== 'undefined') {
    window.addEventListener('image-workspace-refresh-iterate-select', refreshIterateHandler)
    window.addEventListener('image-workspace-refresh-text-models', refreshTextModelsHandler)
    window.addEventListener('image-workspace-refresh-image-models', refreshImageModelsHandler)
    window.addEventListener('image-workspace-refresh-templates', refreshTemplatesHandler)
  }

  await templateSelection.refreshOptimizeTemplates()
  await templateSelection.refreshIterateTemplates()
})

onUnmounted(() => {
  if (optimizationController && !optimizationController.signal.aborted) {
    optimizationAbortKind = 'unmounted'
    optimizationController.abort(new DOMException('unmounted', 'AbortError'))
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('image-workspace-refresh-iterate-select', refreshIterateHandler)
    window.removeEventListener('image-workspace-refresh-text-models', refreshTextModelsHandler)
    window.removeEventListener('image-workspace-refresh-image-models', refreshImageModelsHandler)
    window.removeEventListener('image-workspace-refresh-templates', refreshTemplatesHandler)
    window.removeEventListener('image-workspace-restore-favorite', handleRestoreFavorite as EventListener)
    window.removeEventListener('image-workspace-restore', handleRestoreHistory as EventListener)
  }
})

// The mobile shell shares the same prompt, variants and business actions as desktop.
const mobileVariants = computed(() => activeVariantIds.value.map(id => {
  const option = (imageModelOptions.value).find(item => String(OptionAccessors.getValue(item)) === variantModelKeyModels[id].value)
  return {
    id,
    sourceLabel: String(versionOptions.value.find(item => item.value === variantVersionModels[id].value)?.label || ''),
    modelLabel: option ? String(OptionAccessors.getPrimary(option)) : t('model.select.placeholder'),
    running: variantRunning[id],
    promptContent: getVariantResult(id)?.metadata?.prompt ?? resolvePromptForSelection(variantVersionModels[id].value).text,
    hasPromptSnapshot: typeof getVariantResult(id)?.metadata?.prompt === 'string',
    disabled: isVariantModelUnsupported(id),
  }
}))
const {
  show: showMobileSource, content: mobileSourceContent, editable: mobileSourceEditable,
  preview: previewMobileSource, edit: editMobileSource,
  read: readVariantSource,
} = useTestSourcePreview({
  mode: 'snapshot',
  readSource: (id) => {
    const selection = variantVersionModels[id].value
    return {
      content: resolvePromptForSelection(selection).text,
      editable: selection === 'workspace' || selection === 0,
      view: selection === 'workspace' ? 'workspace' : 'original',
    }
  },
  onEdit: async (view) => {
    if (view === 'original') sourceCollapsed.value = false
    await showOptimizationSection(view)
  },
})
watch(() => optimizing.value, (running, previous) => {
  if (isCompact.value && running) compactAutoFolded.value = true
  if (running && !previous) showOptimization()
})
// Optional Web host update checkpoint; runtime state stays owned by this workspace.
defineExpose({
  isUpdateBusy: () => optimizing.value || isIterating.value || isAnyVariantRunning.value || isAnalyzing.value || isGenerating.value || evaluation.isAnyEvaluating.value,
})
</script>

<style scoped>
.image-multiimage-workspace { position: relative; height: 100%; min-height: 0; overflow: visible; }
.image-multiimage-workspace.compact-two-region :deep(.image-upload-card--empty) {
  flex: 0 0 100%;
  width: 100%;
  min-width: 0;
  min-height: 60px;
}

.image-multiimage-workspace:not(.compact-two-region) .variant-result-card {
  border-color: var(--ui-border);
  border-radius: var(--ui-radius-lg);
}

.image-multiimage-workspace:not(.compact-two-region) .image-result-prompt {
  border: 0;
  background-color: var(--ui-surface-subtle);
  border-radius: var(--ui-radius-lg);
}

.ui-panel-title {
  color: var(--ui-text-1);
}

.test-area-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.test-area-label { white-space: nowrap; }
.variant-deck { display: grid; gap: 12px; width: 100%; }
.variant-cell { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.variant-cell__controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-width: 0;
  flex-wrap: wrap;
}
.variant-cell__controls--stacked {
  flex-direction: column;
  align-items: stretch;
  justify-content: flex-start;
  flex-wrap: nowrap;
}
.variant-cell__meta {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex-wrap: wrap;
}
.variant-cell__actions {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1 1 auto;
}
.variant-cell__label { flex-shrink: 0; }
.variant-cell__model {
  flex: 1 1 auto;
  min-width: 0;
}
.variant-cell__support {
  display: block;
  margin-top: 6px;
  font-size: 12px;
  line-height: 1.35;
}
.variant-cell__run { flex-shrink: 0; }
.variant-cell__run-trigger {
  display: inline-flex;
}
.variant-results-wrap { flex: 1; min-height: 0; overflow: hidden; }
.variant-results { display: grid; gap: 12px; height: 100%; min-height: 0; }
.variant-result-card { height: 100%; min-height: 0; overflow: hidden; display: flex; flex-direction: column; }
.variant-result-card :deep(.n-card__content) { height: 100%; max-height: 100%; overflow: hidden; }
.result-container {
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
}
.result-body {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

</style>
