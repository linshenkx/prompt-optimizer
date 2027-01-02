import type { FavoritePrompt } from '@prompt-optimizer/core'
import {
  parseFavoriteReproducibility,
  type FavoriteReproducibilityVariable,
} from './favorite-reproducibility'

export interface VisualRecipeSummary {
  isRecipe: boolean
  modeLabel: string
  variables: FavoriteReproducibilityVariable[]
  exampleCount: number
  modelSpecs: string[]
  referenceMediaCount: number
  outputMediaCount: number
  hasVideoCover: boolean
}

export interface VisualRecipeHtmlLabels {
  recipeBadge: string
  referenceInputLabel: string
  outputPreviewLabel: string
  videoCoverLabel: string
  modelSpecTitle: string
  requiredLabel: string
  variablesTitle: string
}

const SAFE_VIDEO_SPEC_KEYS = ['duration', 'ratio', 'aspectRatio', 'resolution', 'generateAudio', 'audio'] as const

const SENSITIVE_SPEC_PATTERN =
  /(?:https?:\/\/|sk-[a-zA-Z0-9_-]{8,}|AIza[0-9A-Za-z_-]{10,}|Bearer\s+\S+|[A-Za-z]:\\|\/Users\/|\/home\/|configId|baseURL|apiKey)/i

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value)

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

export function sanitizePublicModelSummary(raw: string | undefined): string | undefined {
  if (!raw) return undefined
  const parts = raw
    .split(/\s*[·|]\s*/)
    .map((item) => item.trim())
    .filter((item) => item && !SENSITIVE_SPEC_PATTERN.test(item))
  return parts.length > 0 ? parts.join(' · ') : undefined
}

function collectSafeVideoSpecText(metadata: Record<string, unknown>): string | undefined {
  const parts: string[] = []
  if (typeof metadata.modelName === 'string' && metadata.modelName.trim()) {
    const cleanName = sanitizePublicModelSummary(metadata.modelName)
    if (cleanName) parts.push(cleanName)
  }
  const videoParams = isRecord(metadata.videoParams) ? metadata.videoParams : null
  if (videoParams) {
    for (const key of SAFE_VIDEO_SPEC_KEYS) {
      const value = videoParams[key]
      if (value === undefined || value === null || value === '') continue
      if (key === 'duration') parts.push(`${value}s`)
      else if (typeof value === 'boolean') parts.push(`${key}:${value ? 'on' : 'off'}`)
      else parts.push(String(value))
    }
  }
  return parts.length > 0 ? parts.join(' · ') : undefined
}

export function extractVisualRecipeSummary(favorite: FavoritePrompt): VisualRecipeSummary {
  const reproducibility = parseFavoriteReproducibility(favorite)
  const modeParts = [favorite.functionMode, favorite.optimizationMode, favorite.imageSubMode].filter(Boolean)
  const modeLabel = modeParts.join(' / ')
  const specsSet = new Set<string>()
  let referenceMediaCount = 0
  let outputMediaCount = 0
  let hasVideoCover = favorite.functionMode === 'video'

  const media = isRecord(favorite.metadata) && isRecord(favorite.metadata.media)
    ? favorite.metadata.media
    : null
  if (media) {
    if (typeof media.coverAssetId === 'string' && media.coverAssetId.trim()) outputMediaCount += 1
    else if (typeof media.coverUrl === 'string' && media.coverUrl.trim()) outputMediaCount += 1
    if (Array.isArray(media.assetIds)) outputMediaCount += media.assetIds.length
    if (Array.isArray(media.urls)) outputMediaCount += media.urls.length
  }

  for (const example of reproducibility.examples) {
    referenceMediaCount += example.inputImageAssetIds.length + example.inputImages.length
    outputMediaCount += example.imageAssetIds.length + example.images.length
    const cleanOutput = sanitizePublicModelSummary(example.outputText)
    if (cleanOutput) specsSet.add(cleanOutput)
    if (example.metadata) {
      if ('videoParams' in example.metadata) hasVideoCover = true
      const videoSpec = collectSafeVideoSpecText(example.metadata)
      if (!cleanOutput && videoSpec) specsSet.add(videoSpec)
    }
  }

  const isRecipe =
    reproducibility.variables.length > 0 ||
    specsSet.size > 0 ||
    referenceMediaCount > 0 ||
    hasVideoCover

  return {
    isRecipe,
    modeLabel,
    variables: reproducibility.variables,
    exampleCount: reproducibility.examples.length,
    modelSpecs: Array.from(specsSet).slice(0, 4),
    referenceMediaCount,
    outputMediaCount,
    hasVideoCover,
  }
}

export function buildVisualRecipeCardCss(): string {
  return `
    .recipe-strip { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
    .recipe-pill {
      display: inline-flex; align-items: center; gap: 5px;
      border: 1px solid rgba(84, 91, 184, 0.22); border-radius: 999px;
      padding: 4px 10px; background: var(--color-muted);
      color: var(--color-primary); font-size: 12px; font-weight: 600;
    }
    .recipe-pill--spec {
      border-color: var(--color-accent-border);
      background: var(--color-accent-surface);
      color: var(--color-accent-foreground);
    }
    .recipe-vars-grid {
      display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 10px;
    }
    .recipe-var-card {
      border: 1px solid var(--color-border); border-radius: 8px;
      background: var(--color-surface-elevated); padding: 10px 12px;
    }
    .recipe-var-head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    .recipe-var-token {
      font-family: "JetBrains Mono", "Cascadia Code", ui-monospace, Menlo, Consolas, monospace;
      font-size: 12.5px; font-weight: 700; color: var(--color-primary);
    }
    .recipe-var-req {
      border-radius: 4px; padding: 1px 5px; font-size: 10.5px; font-weight: 600;
      background: var(--color-accent-surface); color: var(--color-accent-foreground);
    }
    .recipe-var-default {
      margin-top: 5px; font-size: 12.5px; color: var(--color-foreground);
      word-break: break-word;
    }
    .recipe-var-desc { margin-top: 3px; font-size: 12px; color: var(--color-foreground-muted); }
    .recipe-media-label {
      display: inline-block; margin-top: 8px; font-size: 11px; font-weight: 700;
      letter-spacing: 0.03em; text-transform: uppercase; color: var(--color-foreground-muted);
    }`
}

export function renderVisualRecipeHeaderStripHtml(
  summary: VisualRecipeSummary,
  labels: VisualRecipeHtmlLabels,
  showSpecs: boolean,
): string {
  const pills: string[] = []
  if (summary.isRecipe) pills.push(`<span class="recipe-pill">${escapeHtml(labels.recipeBadge)}</span>`)
  if (summary.modeLabel) pills.push(`<span class="recipe-pill">${escapeHtml(summary.modeLabel)}</span>`)
  if (summary.variables.length > 0) {
    pills.push(`<span class="recipe-pill">{{}} × ${summary.variables.length}</span>`)
  }
  if (showSpecs) {
    for (const spec of summary.modelSpecs) {
      pills.push(`<span class="recipe-pill recipe-pill--spec">${escapeHtml(spec)}</span>`)
    }
  }
  return pills.length > 0 ? `<div class="recipe-strip">${pills.join('')}</div>` : ''
}

export function renderVisualRecipeVariablesHtml(
  variables: readonly FavoriteReproducibilityVariable[],
  requiredLabel: string,
): string {
  if (variables.length === 0) return ''
  const cards = variables.map((variable) => `
    <div class="recipe-var-card">
      <div class="recipe-var-head">
        <span class="recipe-var-token">{{${escapeHtml(variable.name)}}}</span>
        ${variable.required ? `<span class="recipe-var-req">${escapeHtml(requiredLabel)}</span>` : ''}
      </div>
      ${variable.defaultValue ? `<div class="recipe-var-default">${escapeHtml(variable.defaultValue)}</div>` : ''}
      ${variable.description ? `<div class="recipe-var-desc">${escapeHtml(variable.description)}</div>` : ''}
    </div>
  `).join('\n')
  return `<div class="recipe-vars-grid">${cards}</div>`
}

export function drawRoundedRect(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2)
  context.beginPath()
  context.moveTo(x + r, y)
  context.arcTo(x + width, y, x + width, y + height, r)
  context.arcTo(x + width, y + height, x, y + height, r)
  context.arcTo(x, y + height, x, y, r)
  context.arcTo(x, y, x + width, y, r)
  context.closePath()
}

export function drawRecipePngBadgeRow(
  context: CanvasRenderingContext2D,
  badges: readonly string[],
  startX: number,
  y: number,
  maxWidth: number,
): number {
  let x = startX
  let rowY = y
  const pillHeight = 36
  const gap = 10
  context.font = '600 18px sans-serif'
  for (const raw of badges.filter(Boolean)) {
    const label = raw.length > 38 ? `${raw.slice(0, 38)}…` : raw
    const pillWidth = Math.min(maxWidth, Math.ceil(context.measureText(label).width) + 28)
    if (x > startX && x + pillWidth > startX + maxWidth) {
      x = startX
      rowY += pillHeight + 8
    }
    context.fillStyle = '#e6e9f9'
    if (
      typeof context.beginPath === 'function' &&
      typeof context.moveTo === 'function' &&
      typeof context.arcTo === 'function' &&
      typeof context.closePath === 'function' &&
      typeof context.fill === 'function'
    ) {
      drawRoundedRect(context, x, rowY, pillWidth, pillHeight, 18)
      context.fill()
    } else {
      context.fillRect(x, rowY, pillWidth, pillHeight)
    }
    context.fillStyle = '#545bb8'
    context.fillText(label, x + 14, rowY + 24)
    x += pillWidth + gap
  }
  return rowY + pillHeight + 16
}
