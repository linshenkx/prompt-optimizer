<template>
  <AdaptiveModal
    show preset="card" presentation="picker" :title="title"
    :style="{ width: 'min(540px, 94vw)' }" :bordered="false" closable
    :mask-closable="!busy" data-testid="image-reference-dialog"
    @paste="paste" @update:show="visible => { if (!visible) close() }"
  >
    <NSpace vertical :size="14">
      <template v-if="!pendingPreview">
        <NText depth="2" class="image-reference-hint">{{ description }}</NText>
        <ReferenceModelSwitch kind="image" test-id="image-reference" :disabled="busy" @change="$emit('configure')" />
        <ReferenceImagePicker
          class="reference-image-input" :items="selection ? [selection.item] : []"
          :multiple="false" :max="1" replaceable :disabled="busy" :loading="preparing"
          :upload-text="t('imageWorkspace.referenceImage.pickHint')" preview-fit="contain"
          upload-test-id="image-reference-picker" upload-card-test-id="image-reference-choose"
          preview-test-id="image-reference-preview" replace-test-id="image-reference-replace"
          @select-files="selectFiles" @remove="clearSelection"
        />

        <div class="image-reference-field" data-testid="image-reference-subject-field">
          <div class="image-reference-row">
            <NText depth="2" class="image-reference-label">{{ t('imageWorkspace.referenceImage.subjectBriefLabel') }}</NText>
            <NButton
              v-if="canFillCurrentBrief"
              text
              size="tiny"
              type="primary"
              :disabled="busy"
              data-testid="image-reference-use-current-brief"
              @click="fillCurrentBrief"
            >
              {{ t('imageWorkspace.referenceImage.useCurrentBrief') }}
            </NButton>
          </div>
          <NInput
            v-model:value="subjectBrief"
            type="textarea"
            clearable
            :autosize="{ minRows: 2, maxRows: 4 }"
            :disabled="busy"
            :placeholder="t('imageWorkspace.referenceImage.subjectBriefPlaceholder')"
            data-testid="image-reference-subject-brief"
          />
        </div>

        <NCheckbox v-model:checked="extractVariables" :disabled="busy" data-testid="image-reference-extract-vars">
          {{ t('imageWorkspace.referenceImage.extractVariables') }}
        </NCheckbox>

        <NText v-if="busy" depth="2" role="status">{{ t('imageWorkspace.referenceImage.analyzing') }}</NText>
      </template>

      <div v-else class="image-reference-result" data-testid="image-reference-result-preview">
        <NText strong>{{ t('imageWorkspace.referenceImage.recipeReady') }}</NText>
        <NInput
          v-model:value="pendingPrompt"
          type="textarea"
          :autosize="{ minRows: 4, maxRows: 10 }"
          data-testid="image-reference-result-text"
        />
        <div v-if="pendingVariableKeys.length > 0" class="image-reference-vars" data-testid="image-reference-result-vars">
          <NText depth="2" class="image-reference-label">{{ t('imageWorkspace.referenceImage.variablePreview') }}</NText>
          <div v-for="varName in pendingVariableKeys" :key="varName" class="image-reference-var-row">
            <code class="image-reference-var-row__name">{{ formatToken(varName) }}</code>
            <NInput
              size="small"
              :value="pendingDefaults[varName]"
              :placeholder="t('imageWorkspace.referenceImage.defaultValuePlaceholder')"
              :data-testid="`image-reference-var-default-${varName}`"
              @update:value="val => pendingDefaults[varName] = val"
            />
          </div>
        </div>
      </div>

      <NAlert v-if="error" type="error" role="alert">{{ error }}</NAlert>
    </NSpace>
    <template #action>
      <NSpace justify="end">
        <NButton data-testid="image-reference-cancel" @click="close">{{ t('common.cancel') }}</NButton>
        <NButton
          v-if="pendingPreview"
          type="primary"
          data-testid="image-reference-apply"
          @click="applyPending"
        >
          {{ t('imageWorkspace.referenceImage.applyToPrompt') }}
        </NButton>
        <NButton
          v-else
          type="primary"
          :loading="busy"
          :disabled="!selection || preparing || busy"
          data-testid="image-reference-submit"
          @click="generate"
        >
          {{ t('imageWorkspace.referenceImage.generate') }}
        </NButton>
      </NSpace>
    </template>
  </AdaptiveModal>
</template>

<script setup lang="ts">
import { computed, inject, onBeforeUnmount, ref, shallowRef, type Ref } from 'vue'
import { NAlert, NButton, NCheckbox, NInput, NSpace, NText } from 'naive-ui'
import { useI18n } from 'vue-i18n'
import type { ImageInputRef } from '@prompt-optimizer/core'
import { useImageInputPreparation } from '../../composables/image/useImageInputPreparation'
import type { ReferenceActionKind } from '../../composables/image/useReferenceImageActions'
import { useFunctionModelManager } from '../../composables/model/useFunctionModelManager'
import { useToast } from '../../composables/ui/useToast'
import { resolveReferencePromptPreview, type ReferencePromptPreview } from '../../services/ImageStyleExtractor'
import { getI18nErrorMessage } from '../../utils/error'
import type { AppServices } from '../../types/services'
import AdaptiveModal from '../common/AdaptiveModal.vue'
import ReferenceModelSwitch from '../media/ReferenceModelSwitch.vue'
import ReferenceImagePicker, { type ReferenceImageItem } from '../media/ReferenceImagePicker.vue'

const props = withDefaults(defineProps<{ kind?: ReferenceActionKind; originalPrompt: string }>(), {
  kind: 'replicate',
})
const emit = defineEmits<{
  close: []
  configure: []
  busy: [value: boolean]
  apply: [preview: ReferencePromptPreview, imageSrc: string]
}>()
const { t } = useI18n()
const toast = useToast()
const services = inject<Ref<AppServices | null>>('services', ref(null))
const models = useFunctionModelManager(services)
const { prepareInputRefs } = useImageInputPreparation()
const title = computed(() => t('imageWorkspace.referenceImage.replicateAction'))
const description = computed(() => t('imageWorkspace.referenceImage.replicateActionDescription'))
const selection = shallowRef<{ input: ImageInputRef; item: ReferenceImageItem } | null>(null)
const subjectBrief = ref(props.kind === 'style-learn' ? props.originalPrompt.trim() : '')
const extractVariables = ref(true)
const preparing = ref(false)
const busy = ref(false)
const error = ref('')
const pendingPreview = shallowRef<ReferencePromptPreview | null>(null)
const pendingPrompt = ref('')
const pendingDefaults = ref<Record<string, string>>({})
const pendingImageSrc = ref('')
let active = true

const canFillCurrentBrief = computed(() => {
  const current = props.originalPrompt.trim()
  return Boolean(current) && current !== subjectBrief.value.trim()
})
const pendingVariableKeys = computed(() => Object.keys(pendingDefaults.value))
const formatToken = (name: string) => `{{${name}}}`

function fillCurrentBrief() {
  subjectBrief.value = props.originalPrompt.trim()
}

function clearSelection() {
  selection.value = null
  error.value = ''
}

async function selectFiles([file]: File[]) {
  if (!file || preparing.value || busy.value) return
  preparing.value = true
  error.value = ''
  try {
    const [input] = await prepareInputRefs([file], {}, false) || []
    if (!active || !input) return
    const src = `data:${input.mimeType || 'image/png'};base64,${input.b64}`
    selection.value = { input, item: { id: file.name, label: file.name, src } }
  } catch (cause) {
    if (active) error.value = getI18nErrorMessage(cause, t('imageWorkspace.upload.processingFailed'))
  } finally {
    if (active) preparing.value = false
  }
}

function paste(event: ClipboardEvent) {
  if (pendingPreview.value) return
  const image = Array.from(event.clipboardData?.files || []).find(file => file.type.startsWith('image/'))
  if (!image || busy.value || preparing.value) return
  event.preventDefault()
  void selectFiles([image])
}

function close() {
  active = false
  emit('close')
}
onBeforeUnmount(() => { active = false })

function applyPending() {
  const base = pendingPreview.value
  if (!base) return
  const cleanedDefaults = Object.fromEntries(
    Object.entries(pendingDefaults.value)
      .filter(([k]) => k.trim())
      .map(([k, v]) => [k.trim(), v.trim()]),
  )
  emit('apply', {
    ...base,
    prompt: pendingPrompt.value,
    variableDefaults: cleanedDefaults,
  }, pendingImageSrc.value)
}

async function generate() {
  const selected = selection.value
  if (!selected || preparing.value || busy.value) return
  busy.value = true
  emit('busy', true)
  error.value = ''
  try {
    await models.initialize()
    if (!active) return
    const key = models.effectiveImageRecognitionModel.value
    const config = key ? await services.value?.modelManager?.getModel(key) : null
    if (!active) return
    if (!config) {
      toast.info(t('functionModel.noImageRecognitionModel'))
      emit('configure')
      return
    }
    const targetBrief = subjectBrief.value.trim()
    const preview = await resolveReferencePromptPreview({
      mode: targetBrief ? 'migrate' : 'replicate',
      originalPrompt: targetBrief,
      referenceMode: 'text2image',
      extractVariables: extractVariables.value,
      modelConfig: config,
      templateManager: services.value?.templateManager,
      imageB64: selected.input.b64,
      mimeType: selected.input.mimeType || 'image/png',
    })
    if (!active) return
    if (Object.keys(preview.variableDefaults).length > 0) {
      pendingPreview.value = preview
      pendingPrompt.value = preview.prompt
      pendingDefaults.value = { ...preview.variableDefaults }
      pendingImageSrc.value = selected.item.src
    } else {
      emit('apply', preview, selected.item.src)
    }
  } catch (cause) {
    if (active) error.value = getI18nErrorMessage(cause, t('imageWorkspace.input.extractFailed'))
  } finally {
    if (active) {
      busy.value = false
      emit('busy', false)
    }
  }
}
</script>

<style scoped>
.image-reference-hint { color: var(--ui-text-2); font-size: var(--ui-text-sm); line-height: 1.5; }
.image-reference-row { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px 12px; }
.image-reference-field { display: flex; flex-direction: column; gap: var(--ui-space-1); }
.image-reference-label { color: var(--ui-text-1); font-size: var(--ui-text-sm); font-weight: 600; }
.image-reference-result {
  display: grid; gap: var(--ui-space-2); padding: var(--ui-space-3);
  border: 1px solid var(--ui-border); border-radius: var(--ui-radius-lg);
  background: var(--ui-surface-subtle); color: var(--ui-text-1);
}
.image-reference-vars { display: grid; gap: 6px; padding-top: 6px; border-top: 1px solid var(--ui-divider); }
.image-reference-var-row { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; gap: 8px; }
.image-reference-var-row__name {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px; padding: 2px 6px; border-radius: var(--ui-radius-sm);
  background: var(--ui-accent-soft); color: var(--ui-accent);
}
.reference-image-input :deep(.image-upload-card--empty) { min-height: 148px; flex-direction: column; }
.reference-image-input :deep(.image-card) { box-sizing: border-box; width: 100%; }
.reference-image-input :deep(.image-card__preview-wrap) { height: min(210px, 28dvh); aspect-ratio: auto; }
</style>
