<template>
  <div class="markdown-renderer">
    <template v-if="suspended" />
    <template v-else-if="sourceMode || streaming">
      <NText v-if="!streaming" depth="3" class="output-source-notice">{{ t('common.outputSourceFallback') }}</NText>
      <OutputSourceView :content="content" :fit-content="disableInternalScroll" :wrap-lines="wrapLines" />
    </template>
    <HtmlPreview v-else-if="expandedPreview" :html="expandedPreview" />
    <NScrollbar v-else-if="!disableInternalScroll" class="markdown-scrollbar" :bordered="false">
      <div ref="markdownContainer" @click="copyCode" class="markdown-content markdown-content--scrollable" />
    </NScrollbar>
    <div v-else ref="markdownContainer" @click="copyCode" class="markdown-content markdown-content--standalone" />
    <Teleport v-for="preview in previewTargets" :key="preview.id" :to="preview.target">
      <HtmlPreview :html="preview.html" />
    </Teleport>
    <span class="markdown-sr-status" role="status" aria-live="polite">{{ copyStatusMessage }}</span>
  </div>
</template>

<script setup>
import { ref, shallowRef, watch, onMounted, onBeforeUnmount, nextTick } from 'vue';
import { NScrollbar, NText } from 'naive-ui';
import { useI18n } from 'vue-i18n';
import DOMPurify from 'dompurify';
import OutputSourceView from './OutputSourceView.vue';
import HtmlPreview from './HtmlPreview.vue';
import { createMarkdownOutputClient } from '../utils/markdown-output-client';

const props = defineProps({
  content: { type: String, default: '' },
  streaming: { type: Boolean, default: false },
  disableInternalScroll: { type: Boolean, default: false },
  htmlPreviews: { type: Boolean, default: false },
  suspended: { type: Boolean, default: false },
  expandPreview: { type: Boolean, default: false },
  wrapLines: { type: Boolean, default: false },
});
const { t, locale } = useI18n();
const markdownContainer = ref(null);
const sourceMode = ref(false);
const previewTargets = shallowRef([]);
const expandedPreview = ref('');
const copyStatusMessage = ref('');
let copyStatusTimer = null;
let copyStatusSeq = 0;
let previews = [];
let client;
let generation = 0;
let html = '';
let cachedContent;
let cachedHtmlPreviews;
let cachedExpandPreview;
let renderedContainer;
let renderedHtml;
let renderedPreviews;
let disposed = false;

// Only buttons created after sanitization can trigger clipboard writes.
const codeBlocks = new Map();
const feedbackTimers = new Map();

const resetCodeButtons = () => {
  for (const timer of feedbackTimers.values()) clearTimeout(timer);
  feedbackTimers.clear();
  codeBlocks.clear();
  copyStatusSeq += 1;
  if (copyStatusTimer) {
    clearTimeout(copyStatusTimer);
    copyStatusTimer = null;
  }
  copyStatusMessage.value = '';
};

const labelCopyButton = (button) => {
  button.setAttribute('aria-label', t('common.copy'));
  button.textContent = t(button.dataset.copied === 'true' ? 'common.copied'
    : button.dataset.copied === 'false' ? 'common.copyFailed' : 'common.copy');
};

watch(() => locale?.value, () => { for (const button of codeBlocks.keys()) labelCopyButton(button); });

const copyCode = async (event) => {
  const button = event.target.closest?.('.code-copy-button');
  const pre = codeBlocks.get(button);
  if (!pre) return;
  let copied = false;
  try {
    await navigator.clipboard.writeText(pre.textContent);
    copied = true;
  } catch {
    // Show the clipboard failure on the control that was activated.
  }
  if (!codeBlocks.has(button)) return;
  clearTimeout(feedbackTimers.get(button));
  button.dataset.copied = String(copied);
  labelCopyButton(button);
  const statusSeq = ++copyStatusSeq;
  if (copyStatusTimer) clearTimeout(copyStatusTimer);
  copyStatusMessage.value = '';
  await nextTick();
  if (statusSeq === copyStatusSeq && !disposed) {
    copyStatusMessage.value = t(copied ? 'common.copied' : 'common.copyFailed');
    copyStatusTimer = setTimeout(() => {
      if (statusSeq !== copyStatusSeq) return;
      copyStatusTimer = null;
      copyStatusMessage.value = '';
    }, 1500);
  }
  feedbackTimers.set(button, setTimeout(() => {
    feedbackTimers.delete(button);
    delete button.dataset.copied;
    labelCopyButton(button);
  }, 1500));
};

const commit = () => {
  const container = markdownContainer.value;
  if (!container || disposed || (container === renderedContainer && html === renderedHtml && previews === renderedPreviews)) return;
  const fragment = DOMPurify.sanitize(html, { RETURN_DOM_FRAGMENT: true });
  resetCodeButtons();
  for (const pre of fragment.querySelectorAll('pre')) {
    const language = pre.querySelector('code')?.className.match(/(?:^|\s)language-([^\s]+)/)?.[1];
    const wrapper = document.createElement('div');
    wrapper.className = 'pre-wrapper';
    const header = document.createElement('div');
    header.className = 'code-block-header';
    const label = document.createElement('span');
    label.className = 'code-language-label';
    label.textContent = language?.toLowerCase() || 'code';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'code-copy-button';
    labelCopyButton(button);
    codeBlocks.set(button, pre);
    header.append(label, button);
    pre.replaceWith(wrapper);
    wrapper.append(header, pre);
  }
  container.replaceChildren(fragment);
  previewTargets.value = previews.flatMap(preview => {
    const target = container.querySelector(`[data-html-preview-slot="${preview.id}"]`);
    if (!target) return [];
    target.className = 'markdown-html-preview';
    return [{ ...preview, target }];
  });
  renderedContainer = container;
  renderedHtml = html;
  renderedPreviews = previews;
};
const render = () => {
  const current = ++generation;
  client?.cancel();
  if (props.streaming || props.suspended) {
    resetCodeButtons();
    expandedPreview.value = '';
    previewTargets.value = []; previews = []; html = '';
    renderedContainer = undefined; renderedHtml = undefined; renderedPreviews = undefined; cachedContent = undefined;
    client?.release();
    return;
  }
  if (!props.htmlPreviews) { previewTargets.value = []; previews = []; expandedPreview.value = ''; }
  if (cachedContent === props.content && cachedHtmlPreviews === props.htmlPreviews && cachedExpandPreview === props.expandPreview && !sourceMode.value) { if (!expandedPreview.value) commit(); return; }
  client?.request(props.content, output => {
    if (disposed || current !== generation) return;
    sourceMode.value = output.kind === 'source';
    cachedContent = props.content;
    cachedHtmlPreviews = props.htmlPreviews;
    cachedExpandPreview = props.expandPreview;
    expandedPreview.value = output.kind === 'html' && props.expandPreview && output.previews?.length === 1 ? output.previews[0].html : '';
    if (expandedPreview.value) {
      resetCodeButtons();
      previewTargets.value = []; previews = []; html = '';
      renderedContainer = undefined; renderedHtml = undefined; renderedPreviews = undefined;
      return;
    }
    if (output.kind === 'html') {
      html = output.html;
      previews = output.previews ?? [];
      if (markdownContainer.value) commit();
      else nextTick(() => { if (current === generation) commit(); });
    } else if (output.kind === 'source') {
      resetCodeButtons();
      // The rich-node lease has been released. Do not retain its detached DOM
      // or cached HTML while this component displays the source fallback.
      html = '';
      previews = []; previewTargets.value = [];
      renderedHtml = undefined;
      renderedPreviews = undefined;
      renderedContainer = undefined;
    }
  }, undefined, props.htmlPreviews);
};
onMounted(() => { client = createMarkdownOutputClient(); render(); });
watch(() => [props.content, props.streaming, props.disableInternalScroll, props.htmlPreviews, props.suspended, props.expandPreview], render, { flush: 'post' });
onBeforeUnmount(() => { resetCodeButtons(); disposed = true; generation++; client?.dispose(); previewTargets.value = []; previews = []; renderedPreviews = undefined; renderedContainer = undefined; });
</script>

<style>
.markdown-renderer {
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  height: 100%;
  overflow: hidden;
}

.markdown-sr-status {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.markdown-renderer > .output-source-notice {
  flex: none;
  padding: var(--ui-space-1) var(--ui-space-3);
  color: var(--ui-text-3);
  font-size: var(--ui-text-xs);
}

.markdown-scrollbar,
.markdown-content--standalone {
  height: 100%;
  max-height: 100%;
}

.markdown-content--standalone {
  overflow-y: auto;
}

.markdown-content--scrollable {
  scrollbar-width: none;
}

.markdown-content::-webkit-scrollbar {
  display: none;
}

.markdown-html-preview {
  height: clamp(320px, 55vh, 640px);
  min-width: 0;
  margin: var(--ui-space-3) 0;
  contain: layout paint;
}

.markdown-content {
  padding: var(--ui-space-3);
  color: var(--ui-text-1);
  font-size: var(--ui-text-base);
  line-height: 1.7;
  overflow-wrap: break-word;
  hyphens: auto;
}

.markdown-content :is(h1, h2, h3, h4, h5, h6) {
  margin: var(--ui-space-3) 0 var(--ui-space-1);
  font-weight: 600;
  line-height: 1.35;
}

.markdown-content h1 {
  margin: var(--md-title-spacing, var(--ui-space-6) 0 var(--ui-space-3));
  font-size: calc(var(--ui-text-xl) * 1.3);
  letter-spacing: -0.02em;
}

.markdown-content h2 {
  margin: var(--md-spacing-lg, var(--ui-space-5) 0 var(--ui-space-2));
  padding-bottom: var(--ui-space-1);
  border-bottom: 1px solid var(--ui-divider);
  font-size: var(--ui-text-xl);
}

.markdown-content h3 {
  margin: var(--md-spacing-md, var(--ui-space-4) 0 var(--ui-space-2));
  font-size: var(--ui-text-lg);
}

.markdown-content :is(h4, h5, h6) {
  font-size: var(--ui-text-base);
}

.markdown-content p {
  margin: var(--ui-space-2) 0;
  white-space: pre-wrap;
}

.markdown-content :is(ul, ol) {
  margin: var(--ui-space-2) 0;
  padding-left: 1.5em;
}

.markdown-content li {
  margin: var(--ui-space-1) 0;
}

.markdown-content li > :is(ul, ol) {
  margin-block: 0;
}

.markdown-content code,
.markdown-content .code-language-label {
  font-family: var(--ui-font-mono);
  hyphens: none;
}

.markdown-content :not(pre) > code {
  padding: 0.08em var(--ui-space-1);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-xs);
  background: var(--ui-surface-muted);
  font-size: 0.92em;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.markdown-content .pre-wrapper {
  margin: var(--ui-space-4) 0;
  overflow: hidden;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-radius-md);
  background: var(--ui-surface-subtle);
}

.markdown-content .code-block-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ui-space-2);
  padding: var(--ui-space-1) var(--ui-space-3);
  border-bottom: 1px solid var(--ui-divider);
  background: var(--ui-surface-muted);
  color: var(--ui-text-2);
  font-size: var(--ui-text-xs);
}

.markdown-content .code-language-label {
  overflow-wrap: anywhere;
}

.markdown-content .code-copy-button {
  padding: var(--ui-space-1) var(--ui-space-2);
  border: 0;
  border-radius: var(--ui-radius-xs);
  background: transparent;
  color: inherit;
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

.markdown-content .code-copy-button:hover {
  background: var(--ui-surface-hover);
  color: var(--ui-text-1);
}

.markdown-content .code-copy-button:focus-visible {
  outline: 2px solid var(--ui-accent);
}

.markdown-content .code-copy-button[data-copied="true"] {
  background: var(--ui-success-soft);
  color: color-mix(in srgb, var(--ui-success) 45%, var(--ui-text-1));
}

.markdown-content pre {
  margin: 0;
  padding: var(--ui-space-3);
  overflow: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--ui-scrollbar-thumb) transparent;
}

.markdown-content pre code {
  font-size: var(--ui-text-sm);
  line-height: 1.55;
  white-space: pre;
}

.markdown-content :is(.hljs-keyword, .hljs-doctag, .hljs-type, .hljs-title, .hljs-template-tag, .hljs-template-variable) {
  color: var(--ui-accent);
}

.markdown-content :is(.hljs-attr, .hljs-attribute, .hljs-number, .hljs-literal, .hljs-meta, .hljs-built_in, .hljs-selector-class, .hljs-symbol, .hljs-section) {
  color: var(--ui-info);
}

.markdown-content :is(.hljs-string, .hljs-regexp, .hljs-name, .hljs-selector-tag, .hljs-quote, .hljs-addition) {
  color: color-mix(in srgb, var(--ui-success) 75%, var(--ui-text-1));
}

.markdown-content :is(.hljs-comment, .hljs-code, .hljs-formula) {
  color: var(--ui-text-2);
}

.markdown-content .hljs-deletion {
  color: var(--ui-error);
  background: var(--ui-error-soft);
}

.markdown-content .hljs-addition {
  background: var(--ui-success-soft);
}

.markdown-content .hljs-emphasis {
  font-style: italic;
}

.markdown-content :is(.hljs-section, .hljs-strong) {
  font-weight: 600;
}

.markdown-content blockquote {
  margin: var(--ui-space-3) 0;
  padding: var(--ui-space-1) var(--ui-space-3);
  border-inline-start: 3px solid var(--ui-accent);
  border-radius: 0 var(--ui-radius-md) var(--ui-radius-md) 0;
  background: var(--ui-surface-subtle);
  color: var(--ui-text-2);
}

.markdown-content table {
  width: 100%;
  margin: var(--ui-space-3) 0;
  border-collapse: collapse;
  font-size: var(--ui-text-sm);
}

.markdown-content :is(th, td) {
  padding: var(--ui-space-1) var(--ui-space-2);
  border: 1px solid var(--ui-border);
}

.markdown-content th {
  background: var(--ui-surface-subtle);
  font-weight: 600;
}

.markdown-content tbody tr:hover {
  background: var(--ui-surface-hover);
}

@media (max-width: 600px) {
  .markdown-content table {
    display: block;
    overflow-x: auto;
  }
}

.markdown-content img {
  max-width: 100%;
  height: auto;
  box-sizing: border-box;
  margin: var(--ui-space-1) 0;
  transition: opacity var(--ui-duration-base) var(--ui-ease);
}

.markdown-content img:not([src]) {
  opacity: 0.5;
}

.markdown-content hr {
  margin: var(--ui-space-5) 0;
  border: 0;
  border-top: 1px solid var(--ui-border);
}

.markdown-content a {
  color: var(--ui-accent);
  text-decoration: underline;
  text-underline-offset: 3px;
}

.markdown-content a:hover {
  text-decoration-thickness: 2px;
}

.markdown-content > *:first-child {
  margin-top: 0 !important;
}

.markdown-content > *:last-child {
  margin-bottom: 0 !important;
}
</style>
