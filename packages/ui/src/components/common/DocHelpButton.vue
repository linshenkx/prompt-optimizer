<template>
  <span class="doc-help-button-root">
    <NTooltip
      trigger="hover"
      :overlay-style="tooltipOverlayStyle"
      :content-style="tooltipContentStyle"
      :theme-overrides="tooltipThemeOverrides"
    >
      <template #trigger>
        <NButton
          quaternary
          circle
          size="small"
          class="doc-help-button"
          :data-testid="testId"
          :title="tooltipText"
          :aria-label="tooltipText"
          @click="showHelp = true"
        >
          <template #icon>
            <NIcon :size="16">
              <UiCircleHelp />
            </NIcon>
          </template>
        </NButton>
      </template>
      <span>{{ tooltipText }}</span>
    </NTooltip>

    <NModal
      v-if="showHelp"
      :show="showHelp"
      preset="card"
      :style="{ width: 'min(92vw, 880px)' }"
      :title="modalTitle"
      size="large"
      :bordered="false"
      :segmented="true"
      @update:show="showHelp = $event"
    >
      <div class="doc-help-button__content" @click="handleContentClick">
        <MarkdownRenderer :content="parsedDoc.bodyMarkdown" :disable-internal-scroll="true" />
      </div>

      <template #action>
        <div class="doc-help-button__actions">
          <NButton quaternary @click="handleOpenExternal">
            <template #icon>
              <NIcon :size="15">
                <UiExternalLink />
              </NIcon>
            </template>
            {{ t('docHelp.openInDocs') }}
          </NButton>
          <NButton type="primary" @click="showHelp = false">
            {{ t('common.close') }}
          </NButton>
        </div>
      </template>
    </NModal>
  </span>
</template>

<script setup lang="ts">
import { CircleHelp as UiCircleHelp, ExternalLink as UiExternalLink } from '@lucide/vue'
import { computed, ref, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { NButton, NIcon, NModal, NTooltip } from 'naive-ui'
import MarkdownRenderer from '../MarkdownRenderer.vue'
import { getSiteDoc, type DocHelpTopic } from '../../docs/site-docs'
import { openExternalUrl } from '../../utils/open-external-url'
import { useTooltipTheme } from '../../composables/ui/useTooltipTheme'

const props = defineProps<{
  topic: DocHelpTopic
  testId?: string
}>()

const { locale, t } = useI18n() as unknown as {
  locale: Ref<string>
  t: (key: string) => string
}

const showHelp = ref(false)

const {
  tooltipThemeOverrides,
  tooltipOverlayStyle,
  tooltipContentStyle,
} = useTooltipTheme({
  maxWidth: '260px',
  whiteSpace: 'normal',
  overflowWrap: 'break-word',
})

const topicKeyMap: Record<DocHelpTopic, string> = {
  'choose-workspace': 'chooseWorkspace',
  'testing-evaluation': 'testingEvaluation',
  models: 'models',
  templates: 'templates',
  variables: 'variables',
  context: 'context',
  arena: 'arena',
  data: 'data',
  'video-workspace': 'videoWorkspace',
}

const i18nKey = computed(() => topicKeyMap[props.topic])
const parsedDoc = computed(() => getSiteDoc(props.topic, locale.value))
const modalTitle = computed(() => parsedDoc.value.title || t(`docHelp.topics.${i18nKey.value}.title`))
const tooltipText = computed(() => t(`docHelp.topics.${i18nKey.value}.tooltip`))

const handleOpenExternal = () => {
  void openExternalUrl(parsedDoc.value.url, { logPrefix: 'DocHelpButton' })
}

const handleContentClick = (event: MouseEvent) => {
  const target = event.target as HTMLElement | null
  const link = target?.closest('a[href]') as HTMLAnchorElement | null
  if (!link) return
  const href = link.getAttribute('href')
  if (!href || !/^https?:\/\//i.test(href)) return
  event.preventDefault()
  void openExternalUrl(href, { logPrefix: 'DocHelpButton' })
}
</script>

<style scoped>
.doc-help-button-root {
  display: inline-flex;
  align-items: center;
  flex-shrink: 0;
}

.doc-help-button {
  opacity: 0.78;
}

.doc-help-button:hover {
  opacity: 1;
}

.doc-help-button__content {
  max-height: min(70vh, 720px);
  overflow: auto;
  padding-right: 4px;
}

.doc-help-button__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
}
</style>
