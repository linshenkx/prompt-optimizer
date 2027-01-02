import { buildHtmlPreviewDocument } from './html-preview'
import {
  ARENA_WATERMARK,
  escapeHtml,
  formatDurationMs,
  formatTokenSummary,
  formatTokensPerSecond,
  type ArenaExportColumn,
  type ArenaExportData,
  type ArenaExportLabels,
} from './arena-export-shared'

export interface ArenaHtmlExportOptions {
  data: ArenaExportData
  labels: ArenaExportLabels
}

const renderMetricChips = (column: ArenaExportColumn, labels: ArenaExportLabels): string => {
  const chips: string[] = []
  if (column.metrics?.ttftMs !== null && column.metrics?.ttftMs !== undefined) {
    chips.push(`<span class="chip chip--metric" title="TTFT">TTFT ${escapeHtml(formatDurationMs(column.metrics.ttftMs))}</span>`)
  }
  if (column.metrics?.totalDurationMs !== null && column.metrics?.totalDurationMs !== undefined) {
    chips.push(`<span class="chip chip--metric">${escapeHtml(formatDurationMs(column.metrics.totalDurationMs))}</span>`)
  }
  if (column.metrics?.tokensPerSecond !== null && column.metrics?.tokensPerSecond !== undefined) {
    chips.push(`<span class="chip chip--metric">${escapeHtml(formatTokensPerSecond(column.metrics.tokensPerSecond))} tok/s</span>`)
  }
  if (column.tokenUsage) {
    const tokens = formatTokenSummary(column.tokenUsage)
    if (tokens !== '-') {
      const breakdown = [
        column.tokenUsage.inputTokens !== null ? `In: ${column.tokenUsage.inputTokens.toLocaleString()}` : '',
        column.tokenUsage.cachedInputTokens ? `Cached: ${column.tokenUsage.cachedInputTokens.toLocaleString()}` : '',
        column.tokenUsage.outputTokens !== null ? `Out: ${column.tokenUsage.outputTokens.toLocaleString()}` : '',
        column.tokenUsage.totalTokens !== null ? `Total: ${column.tokenUsage.totalTokens.toLocaleString()}` : '',
      ].filter(Boolean).join(' · ')
      chips.push(`<span class="chip chip--token" title="${escapeHtml(breakdown)}">${escapeHtml(tokens)} tokens</span>`)
    }
  }
  if (column.kind === 'video' && column.video) {
    if (column.video.specsSummary) {
      chips.push(`<span class="chip chip--metric">${escapeHtml(column.video.specsSummary)}</span>`)
    }
    if (column.video.costLabel) {
      chips.push(`<span class="chip chip--token">${escapeHtml(column.video.costLabel)}</span>`)
    }
  }
  const statusMap: Record<ArenaExportColumn['status'], string> = {
    success: labels.statusSuccess,
    error: labels.statusError,
    cancelled: labels.statusCancelled,
    running: labels.statusRunning,
    idle: labels.statusPending,
  }
  if (column.status !== 'success') {
    chips.push(`<span class="chip chip--status chip--${escapeHtml(column.status)}">${escapeHtml(statusMap[column.status])}</span>`)
  }
  return chips.join('')
}

const renderColumnHtml = (
  column: ArenaExportColumn,
  index: number,
  labels: ArenaExportLabels,
  anonymous: boolean,
): string => {
  const previewId = `arena-preview-${index}`
  const hasPreview = Boolean(column.htmlCandidate)
  const previewDoc = hasPreview
    ? buildHtmlPreviewDocument(column.htmlCandidate, previewId)
    : ''

  const reasoningBlock = column.reasoningText
    ? `<details class="reasoning">
        <summary>${escapeHtml(labels.reasoningTitle)}</summary>
        <pre class="reasoning-pre">${escapeHtml(column.reasoningText)}</pre>
      </details>`
    : ''

  const imagesBlock = column.images.length
    ? `<div class="col-images">${column.images
        .map((src, imgIdx) => `<img src="${escapeHtml(src)}" alt="${escapeHtml(column.displayName)} ${imgIdx + 1}" data-zoom-src="${escapeHtml(src)}" />`)
        .join('')}</div>`
    : ''

  const videoBlock = column.kind === 'video' && column.video
    ? (() => {
        const badge = escapeHtml(labels.videoPreviewBadge || 'VIDEO')
        if (column.video.videoUrl && !column.video.expired) {
          const posterAttr = column.video.coverImage ? ` poster="${escapeHtml(column.video.coverImage)}"` : ''
          return `<div class="col-video">
            <video class="col-video-player" controls playsinline preload="metadata"${posterAttr} src="${escapeHtml(column.video.videoUrl)}"></video>
            <div class="col-video-bar">
              <span class="chip chip--metric">${badge}</span>
              ${column.video.specsSummary ? `<span class="col-video-meta">${escapeHtml(column.video.specsSummary)}</span>` : ''}
              <a class="col-video-link" href="${escapeHtml(column.video.videoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(labels.videoOpenLink || 'Open video')}</a>
            </div>
          </div>`
        }
        if (column.video.coverImage) {
          return `<div class="col-video">
            <img class="col-video-poster" src="${escapeHtml(column.video.coverImage)}" alt="${escapeHtml(column.displayName)}" data-zoom-src="${escapeHtml(column.video.coverImage)}" />
            <div class="col-video-bar">
              <span class="chip chip--metric">${badge}</span>
              ${column.video.specsSummary ? `<span class="col-video-meta">${escapeHtml(column.video.specsSummary)}</span>` : ''}
              ${column.video.expired ? `<span class="col-video-meta">${escapeHtml(labels.videoExpiredNote || 'Link expired')}</span>` : ''}
            </div>
          </div>`
        }
        return column.video.specsSummary
          ? `<div class="col-video"><div class="col-video-bar"><span class="chip chip--metric">${badge}</span><span class="col-video-meta">${escapeHtml(column.video.specsSummary)}</span></div></div>`
          : ''
      })()
    : ''

  const errorBlock = column.errorText
    ? `<div class="col-error" role="alert">${escapeHtml(labels.errorPrefix)}: ${escapeHtml(column.errorText)}</div>`
    : ''

  const outputBlock = hasPreview
    ? `<div class="artifact" data-artifact>
        <div class="artifact-tabs" role="tablist">
          <button type="button" class="tab-btn is-active" role="tab" aria-selected="true" data-tab="preview">${escapeHtml(labels.previewTab)}</button>
          <button type="button" class="tab-btn" role="tab" aria-selected="false" data-tab="source">${escapeHtml(labels.sourceTab)}</button>
          <button type="button" class="copy-btn" data-copy-target="source">${escapeHtml(labels.copyButton)}</button>
        </div>
        <div class="artifact-pane is-active" data-pane="preview">
          <iframe class="preview-frame" sandbox="allow-scripts" referrerpolicy="no-referrer" title="${escapeHtml(column.displayName)}" srcdoc="${escapeHtml(previewDoc)}"></iframe>
        </div>
        <div class="artifact-pane" data-pane="source">
          <pre class="output-pre" data-copy-source>${escapeHtml(column.resultText)}</pre>
        </div>
      </div>`
    : column.resultText
      ? `<div class="copyable-block">
          <button type="button" class="copy-btn copy-btn--floating" data-copy-button>${escapeHtml(labels.copyButton)}</button>
          <pre class="output-pre" data-copy-source>${escapeHtml(column.resultText)}</pre>
        </div>`
      : (!column.images.length && !videoBlock && !column.errorText
          ? `<div class="empty">${escapeHtml(labels.emptyOutput)}</div>`
          : '')

  return `<article class="column-card">
    <header class="column-header">
      <div class="column-title-row">
        <span class="letter-badge ${anonymous ? 'letter-badge--blind' : ''}">${escapeHtml(column.letter)}</span>
        <div class="column-titles">
          <h3>${escapeHtml(column.displayName)}</h3>
          ${column.providerName ? `<span class="provider">${escapeHtml(column.providerName)}</span>` : ''}
        </div>
      </div>
      ${column.parameterSummary ? `<div class="params">${escapeHtml(column.parameterSummary)}</div>` : ''}
      <div class="chips">${renderMetricChips(column, labels)}</div>
    </header>
    <div class="column-body">
      ${errorBlock}
      ${reasoningBlock}
      ${videoBlock}
      ${imagesBlock}
      ${outputBlock}
    </div>
  </article>`
}

export const createArenaHtmlReport = (
  options: ArenaHtmlExportOptions,
): { blob: Blob; html: string } => {
  const { data, labels } = options
  const eyebrow = data.anonymous ? labels.eyebrowBlind : labels.eyebrow
  const createdText = new Date(data.createdAt).toLocaleString(labels.htmlLang)
  const titleText = data.anonymous
    ? labels.eyebrowBlind
    : `${data.columns.map((c) => c.displayName).slice(0, 3).join(' vs ')} - ${labels.titleSuffix}`

  const refImagesSection = data.referenceImages.length
    ? `<div class="ref-images">
        <div class="ref-label">${escapeHtml(labels.referenceImagesTitle)} (${data.referenceImages.length})</div>
        <div class="ref-grid">${data.referenceImages.map((src, i) => `<img src="${escapeHtml(src)}" alt="${escapeHtml(labels.referenceImagesTitle)} ${i + 1}" data-zoom-src="${escapeHtml(src)}" />`).join('')}</div>
      </div>`
    : ''

  const html = `<!doctype html>
<html lang="${escapeHtml(labels.htmlLang)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(titleText)}</title>
  <style>
    :root {
      color-scheme: light;
      --bg: #eaecef;
      --surface: #f5f6f9;
      --surface-2: #eff1f6;
      --border: #d6dbe6;
      --ink: #1d2331;
      --muted: #556074;
      --primary: #545bb8;
      --primary-soft: #e6e9f9;
      --accent: #9b5332;
      --accent-soft: #f4eee3;
      --accent-border: #d9cbb6;
      --error: #b42318;
      --error-bg: #fef3f2;
      --mono: "JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", ui-sans-serif, system-ui, sans-serif;
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--bg); color: var(--ink); -webkit-font-smoothing: antialiased; }
    .top-strip { height: 6px; background: linear-gradient(90deg, var(--primary) 0 220px, var(--accent) 220px 320px, var(--border) 320px 100%); }
    main { width: min(1560px, 100%); margin: 0 auto; padding: 24px 20px 44px; display: flex; flex-direction: column; gap: 16px; }
    .report-header { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; padding: 20px 24px; display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; }
    .eyebrow { display: inline-flex; align-items: center; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; background: ${data.anonymous ? 'var(--accent-soft)' : 'var(--primary-soft)'}; color: ${data.anonymous ? 'var(--accent)' : 'var(--primary)'}; border: 1px solid ${data.anonymous ? 'var(--accent-border)' : 'rgba(84,91,184,.22)'}; }
    .meta { font-size: 12.5px; color: var(--muted); font-family: var(--mono); margin-top: 6px; }
    .layout-switch { display: inline-flex; gap: 4px; padding: 3px; border-radius: 8px; background: var(--surface-2); border: 1px solid var(--border); }
    .layout-btn { border: 0; background: transparent; color: var(--muted); font: inherit; font-size: 12.5px; font-weight: 600; padding: 5px 11px; border-radius: 6px; cursor: pointer; }
    .layout-btn.is-active { background: #fff; color: var(--ink); box-shadow: 0 1px 2px rgba(20,26,40,.08); }
    .task-card { background: var(--surface); border: 1px solid var(--border); border-left: 4px solid var(--primary); border-radius: 10px; padding: 16px 20px; }
    .task-card h2 { margin: 0 0 8px; font-size: 12px; letter-spacing: .04em; text-transform: uppercase; color: var(--primary); }
    .task-pre, .output-pre, .reasoning-pre { margin: 0; white-space: pre-wrap; word-break: break-word; font-family: var(--mono); font-size: 13px; line-height: 1.65; }
    .task-pre { padding: 12px 68px 12px 14px; background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px; }
    .ref-images { margin-top: 12px; }
    .ref-label { font-size: 12px; font-weight: 600; color: var(--muted); margin-bottom: 8px; }
    .ref-grid { display: flex; flex-wrap: wrap; gap: 10px; }
    .ref-grid img { width: 88px; height: 88px; object-fit: contain; background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px; padding: 3px; cursor: zoom-in; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 14px; align-items: stretch; }
    .grid.is-stacked { grid-template-columns: minmax(0, 1fr); }
    .column-card { background: var(--surface); border: 1px solid var(--border); border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; min-width: 0; }
    .column-header { padding: 14px 16px; border-bottom: 1px solid var(--border); background: #fafbfd; display: flex; flex-direction: column; gap: 8px; }
    .column-title-row { display: flex; align-items: center; gap: 10px; min-width: 0; }
    .letter-badge { flex-shrink: 0; width: 26px; height: 26px; border-radius: 6px; display: inline-flex; align-items: center; justify-content: center; font-family: var(--mono); font-size: 13px; font-weight: 700; background: var(--primary-soft); color: var(--primary); }
    .letter-badge--blind { background: var(--accent-soft); color: var(--accent); }
    .column-titles { min-width: 0; }
    .column-titles h3 { margin: 0; font-size: 15px; line-height: 1.3; overflow-wrap: anywhere; }
    .provider { font-size: 12px; color: var(--muted); }
    .params { font-family: var(--mono); font-size: 11.5px; color: var(--muted); overflow-wrap: anywhere; }
    .chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip { font-family: var(--mono); font-size: 11.5px; font-weight: 600; padding: 2px 8px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--border); color: var(--muted); font-variant-numeric: tabular-nums; }
    .chip--token { color: var(--primary); background: var(--primary-soft); border-color: rgba(84,91,184,.2); }
    .chip--error { color: var(--error); background: var(--error-bg); border-color: #fecdca; }
    .column-body { padding: 14px 16px; display: flex; flex-direction: column; gap: 12px; flex: 1; min-height: 0; }
    .reasoning { border: 1px solid var(--border); border-radius: 8px; background: var(--surface-2); }
    .reasoning summary { cursor: pointer; padding: 8px 12px; font-size: 12px; font-weight: 600; color: var(--muted); }
    .reasoning-pre { padding: 0 12px 12px; color: var(--muted); max-height: 320px; overflow: auto; font-size: 12.5px; }
    .col-images { display: grid; gap: 10px; }
    .col-images img { width: 100%; max-height: 520px; object-fit: contain; background: var(--surface-2); border: 1px solid var(--border); border-radius: 8px; cursor: zoom-in; }
    .col-video { display: flex; flex-direction: column; gap: 8px; }
    .col-video-player, .col-video-poster { width: 100%; max-height: 420px; border-radius: 8px; background: #000; object-fit: contain; border: 1px solid var(--border); }
    .col-video-poster { cursor: zoom-in; }
    .col-video-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 12px; color: var(--muted); }
    .col-video-meta { font-family: var(--mono); font-size: 11.5px; }
    .col-video-link { margin-left: auto; color: var(--primary); text-decoration: none; font-weight: 600; }
    .col-video-link:hover { text-decoration: underline; }
    .col-error { padding: 10px 12px; border-radius: 8px; border: 1px solid #fecdca; background: var(--error-bg); color: var(--error); font-size: 13px; }
    .copyable-block { position: relative; }
    .copy-btn { border: 1px solid rgba(84,91,184,.24); background: var(--primary-soft); color: var(--primary); font: inherit; font-size: 12px; font-weight: 600; padding: 3px 9px; border-radius: 6px; cursor: pointer; }
    .copy-btn--floating { position: absolute; top: 8px; right: 8px; }
    .output-pre { padding: 12px 64px 12px 14px; background: #fff; border: 1px solid var(--border); border-radius: 8px; max-height: 580px; overflow: auto; }
    .artifact { border: 1px solid var(--border); border-radius: 8px; overflow: hidden; background: #fff; display: flex; flex-direction: column; }
    .artifact-tabs { display: flex; align-items: center; gap: 6px; padding: 6px 8px; background: var(--surface-2); border-bottom: 1px solid var(--border); }
    .tab-btn { border: 0; background: transparent; color: var(--muted); font: inherit; font-size: 12px; font-weight: 600; padding: 4px 10px; border-radius: 6px; cursor: pointer; }
    .tab-btn.is-active { background: #fff; color: var(--ink); box-shadow: 0 1px 2px rgba(20,26,40,.08); }
    .artifact-tabs .copy-btn { margin-left: auto; }
    .artifact-pane { display: none; }
    .artifact-pane.is-active { display: block; }
    .preview-frame { display: block; width: 100%; height: 420px; border: 0; background: #fff; }
    .artifact .output-pre { border: 0; border-radius: 0; padding: 12px 14px; max-height: 420px; }
    .empty { color: var(--muted); font-size: 13px; padding: 24px 0; text-align: center; }
    footer { text-align: center; font-size: 12.5px; color: var(--muted); padding-top: 8px; }
    .lightbox { position: fixed; inset: 0; background: rgba(15, 20, 32, 0.84); display: none; align-items: center; justify-content: center; padding: 24px; z-index: 9999; cursor: zoom-out; }
    .lightbox.is-open { display: flex; }
    .lightbox img { max-width: 96vw; max-height: 92vh; border-radius: 8px; box-shadow: 0 16px 48px rgba(0,0,0,.45); }
  </style>
</head>
<body>
  <div class="top-strip"></div>
  <main>
    <header class="report-header">
      <div>
        <div class="eyebrow">${escapeHtml(eyebrow)}</div>
        <div class="meta">${escapeHtml(createdText)} · ${data.columns.length} ${escapeHtml(labels.columnsTitle)}</div>
      </div>
      <div class="layout-switch" role="group">
        <button type="button" class="layout-btn is-active" data-layout="grid">${escapeHtml(labels.gridView)}</button>
        <button type="button" class="layout-btn" data-layout="stack">${escapeHtml(labels.stackView)}</button>
      </div>
    </header>
    <section class="task-card">
      <h2>${escapeHtml(labels.promptTitle)}</h2>
      <div class="copyable-block">
        <button type="button" class="copy-btn copy-btn--floating" data-copy-button>${escapeHtml(labels.copyButton)}</button>
        <pre class="task-pre" data-copy-source>${escapeHtml(data.prompt)}</pre>
      </div>
      ${refImagesSection}
    </section>
    <section class="grid" data-arena-grid>
      ${data.columns.map((column, index) => renderColumnHtml(column, index, labels, data.anonymous)).join('\n')}
    </section>
    ${data.watermark ? `<footer>${escapeHtml(ARENA_WATERMARK.projectName)} · ${escapeHtml(ARENA_WATERMARK.displayUrl)}</footer>` : ''}
  </main>
  <div class="lightbox" data-lightbox><img src="" alt="" /></div>
  <script>
    (function () {
      var copiedLabel = ${JSON.stringify(labels.copiedButton)};
      var failedLabel = ${JSON.stringify(labels.copyFailedButton)};
      function flash(btn, text) {
        var orig = btn.getAttribute('data-orig-label') || btn.textContent;
        btn.setAttribute('data-orig-label', orig);
        btn.textContent = text;
        window.setTimeout(function () { btn.textContent = orig; }, 1200);
      }
      function copyText(text, btn) {
        if (!text) return;
        function fallback() {
          var ta = document.createElement('textarea');
          ta.value = text;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.left = '-9999px';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); flash(btn, copiedLabel); }
          catch (e) { flash(btn, failedLabel); }
          finally { document.body.removeChild(ta); }
        }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { flash(btn, copiedLabel); }).catch(fallback);
        } else fallback();
      }
      var grid = document.querySelector('[data-arena-grid]');
      var lightbox = document.querySelector('[data-lightbox]');
      var lightboxImg = lightbox ? lightbox.querySelector('img') : null;
      document.addEventListener('click', function (event) {
        var target = event.target;
        if (!(target instanceof HTMLElement)) return;
        if (target.matches('[data-layout]') && grid) {
          var mode = target.getAttribute('data-layout');
          grid.classList.toggle('is-stacked', mode === 'stack');
          document.querySelectorAll('[data-layout]').forEach(function (el) { el.classList.toggle('is-active', el === target); });
          return;
        }
        if (target.matches('[data-tab]')) {
          var wrap = target.closest('[data-artifact]');
          if (!wrap) return;
          var tab = target.getAttribute('data-tab');
          wrap.querySelectorAll('[data-tab]').forEach(function (btn) {
            var active = btn === target;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
          });
          wrap.querySelectorAll('[data-pane]').forEach(function (pane) {
            pane.classList.toggle('is-active', pane.getAttribute('data-pane') === tab);
          });
          return;
        }
        if (target.matches('[data-copy-button]')) {
          var block = target.closest('.copyable-block');
          var source = block ? block.querySelector('[data-copy-source]') : null;
          copyText(source ? source.textContent : '', target);
          return;
        }
        if (target.matches('[data-copy-target]')) {
          var artifact = target.closest('[data-artifact]');
          var src = artifact ? artifact.querySelector('[data-copy-source]') : null;
          copyText(src ? src.textContent : '', target);
          return;
        }
        var zoomSrc = target.getAttribute('data-zoom-src');
        if (zoomSrc && lightbox && lightboxImg) {
          lightboxImg.setAttribute('src', zoomSrc);
          lightbox.classList.add('is-open');
          return;
        }
        if (lightbox && (target === lightbox || target === lightboxImg)) {
          lightbox.classList.remove('is-open');
        }
      });
    }());
  </script>
</body>
</html>`

  return {
    blob: new Blob([html], { type: 'text/html;charset=utf-8' }),
    html,
  }
}
