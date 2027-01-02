import type {
  FavoritePrompt,
  IImageStorageService,
  PromptContent,
  PromptExample,
} from '@prompt-optimizer/core'
import {
  insertPngInternationalTextChunk,
  insertPngTextChunk,
  isPng,
  readPngTextChunk,
} from './png-text-chunks'

export { insertPngInternationalTextChunk, insertPngTextChunk, readPngTextChunk }

import {
  createFavoriteResourcePackageFromJson,
  type FavoriteResourcePackageExportResult,
} from './favorite-resource-package'
import { parseFavoriteMediaMetadata } from './favorite-media'
import { parseFavoriteReproducibility } from './favorite-reproducibility'
import {
  getEmbeddedFavoritePromptAsset,
  promptContentToEditableText,
} from './favorite-prompt-versions'
import {
  buildVisualRecipeCardCss,
  drawRecipePngBadgeRow,
  extractVisualRecipeSummary,
  renderVisualRecipeHeaderStripHtml,
  renderVisualRecipeVariablesHtml,
} from './visual-recipe-card'

export const FAVORITE_SHARE_SCHEMA_VERSION = 'prompt-optimizer/favorite-share/v1' as const
export const FAVORITE_SHARE_HTML_SCRIPT_ID = 'prompt-optimizer-favorite-share'
const FAVORITE_SHARE_PNG_TEXT_KEYWORD = 'PromptOptimizerFavoriteShare'

export type FavoriteShareSectionKey =
  | 'description'
  | 'content'
  | 'tags'
  | 'media'
  | 'variables'
  | 'examples'
  | 'versions'
  | 'watermark'

export type FavoriteShareSections = Record<FavoriteShareSectionKey, boolean>

export type FavoriteShareBranding = {
  projectName?: string
  projectUrl?: string
}

export type FavoriteShareLabels = {
  htmlLang: string
  documentTitleSuffix: string
  eyebrow: string
  metaPrefix: string
  headerImportNote: string
  copyButton: string
  copiedButton: string
  copyFailedButton: string
  descriptionTitle: string
  promptTitle: string
  tagsTitle: string
  modeTitle: string
  variablesTitle: string
  examplesTitle: string
  versionsTitle: string
  inputTitle: string
  outputTitle: string
  importNoteTitle: string
  currentVersionLabel: string
  htmlImportNoteBody1: string
  htmlImportNoteBody2: string
  pngImportNoteText: string
  pngHeaderBadge: string
  exampleTitle: (index: number) => string
  exampleOutputAlt: (index: number) => string
  exampleInputAlt: (index: number) => string
  versionTitle: (version: number | string, isCurrent: boolean) => string
  parameterSummary: (count: number) => string
  outputImageSummary: (count: number) => string
  inputImageSummary: (count: number) => string
  recipeBadge?: string
  referenceInputLabel?: string
  outputPreviewLabel?: string
  videoCoverLabel?: string
  modelSpecTitle?: string
  requiredLabel?: string
}

export type FavoriteSharePayload = {
  schemaVersion: typeof FAVORITE_SHARE_SCHEMA_VERSION
  format: 'favorite-share'
  createdAt: string
  favoriteTitle: string
  sections: FavoriteShareSections
  branding: FavoriteShareBranding
  packageBase64: string
}

export type FavoriteShareBuildOptions = {
  favorite: FavoritePrompt
  sections: FavoriteShareSections
  branding?: FavoriteShareBranding
  labels?: Partial<FavoriteShareLabels>
  imageStorageServices?: Array<Pick<IImageStorageService, 'getImage'> | null | undefined>
}

export type FavoriteShareBuildResult = {
  favorite: FavoritePrompt
  package: FavoriteResourcePackageExportResult
  payload: FavoriteSharePayload
  mediaSources: string[]
  exampleMedia: Array<{
    outputSources: string[]
    inputSources: string[]
  }>
}

type HtmlShareOptions = FavoriteShareBuildOptions

type PngShareOptions = FavoriteShareBuildOptions & {
  canvasFactory?: () => HTMLCanvasElement
}

const DEFAULT_FAVORITE_SHARE_LABELS: FavoriteShareLabels = {
  htmlLang: 'en',
  documentTitleSuffix: 'Prompt Optimizer Favorite',
  eyebrow: 'Prompt Optimizer Favorite Share',
  metaPrefix: 'Prompt Optimizer favorite share',
  headerImportNote: 'Import: open https://prompt.always200.com/ -> Favorites -> Import -> upload this HTML file.',
  copyButton: 'Copy',
  copiedButton: 'Copied',
  copyFailedButton: 'Failed',
  descriptionTitle: 'Description',
  promptTitle: 'Prompt',
  tagsTitle: 'Tags',
  modeTitle: 'Mode',
  variablesTitle: 'Variables',
  examplesTitle: 'Examples',
  versionsTitle: 'Versions',
  inputTitle: 'Input',
  outputTitle: 'Output',
  importNoteTitle: 'Import Note',
  currentVersionLabel: 'current',
  htmlImportNoteBody1: 'Import: open https://prompt.always200.com/ -> Favorites -> Import -> upload this HTML file.',
  htmlImportNoteBody2: 'Use the original HTML file to restore embedded data and images.',
  pngImportNoteText: 'Import: open https://prompt.always200.com/ -> Favorites -> Import -> upload the original PNG file.\nUse the original image. Screenshots, compression, format conversion, or re-saving may remove import data.',
  pngHeaderBadge: 'Prompt Optimizer Favorite Share',
  exampleTitle: (index) => `Example ${index}`,
  exampleOutputAlt: (index) => `Example ${index} output`,
  exampleInputAlt: (index) => `Example ${index} input`,
  versionTitle: (version, isCurrent) => `v${version}${isCurrent ? ' · current' : ''}`,
  parameterSummary: (count) => `${count} parameter${count > 1 ? 's' : ''}`,
  outputImageSummary: (count) => `${count} output image${count > 1 ? 's' : ''}`,
  inputImageSummary: (count) => `${count} input image${count > 1 ? 's' : ''}`,
  recipeBadge: 'Visual Recipe',
  referenceInputLabel: 'Reference Input',
  outputPreviewLabel: 'Output Preview',
  videoCoverLabel: 'Video Cover',
  modelSpecTitle: 'Model & Specs',
  requiredLabel: 'Required',
}

const resolveFavoriteShareLabels = (labels?: Partial<FavoriteShareLabels>): FavoriteShareLabels => ({
  ...DEFAULT_FAVORITE_SHARE_LABELS,
  ...(labels || {}),
})

export const DEFAULT_FAVORITE_SHARE_SECTIONS: FavoriteShareSections = {
  description: true,
  content: true,
  tags: true,
  media: true,
  variables: true,
  examples: true,
  versions: false,
  watermark: true,
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

const cloneJson = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T

const asTrimmedString = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed || undefined
}

const stripImagesFromPromptContent = (content: PromptContent): PromptContent => {
  if (content.kind !== 'image-prompt') return content
  const next = { ...content }
  delete next.images
  return next
}

const blankPromptContent = (content: PromptContent): PromptContent => {
  if (content.kind === 'messages') {
    return {
      ...content,
      messages: [],
    }
  }

  if (content.kind === 'image-prompt') {
    return {
      kind: 'image-prompt',
      text: '',
    }
  }

  return {
    kind: 'text',
    text: '',
  }
}

const sanitizePromptContent = (
  content: PromptContent,
  sections: FavoriteShareSections,
): PromptContent => {
  const contentFiltered = sections.content ? content : blankPromptContent(content)
  return sections.media ? contentFiltered : stripImagesFromPromptContent(contentFiltered)
}

const stripImagesFromPromptExample = (example: PromptExample): PromptExample => ({
  ...example,
  input: {
    ...example.input,
    images: undefined,
  },
  output: example.output
    ? {
        ...example.output,
        images: undefined,
      }
    : undefined,
})

const sanitizePromptAsset = (
  value: unknown,
  sections: FavoriteShareSections,
): unknown => {
  if (!isRecord(value)) return value
  const asset = cloneJson(value)

  if (isRecord(asset.contract) && !sections.variables) {
    asset.contract.variables = []
  }

  if (Array.isArray(asset.versions)) {
    const currentVersionId = asTrimmedString(asset.currentVersionId)
    const versions = sections.versions
      ? asset.versions
      : asset.versions.filter((version) =>
          isRecord(version) && asTrimmedString(version.id) === currentVersionId,
        )
    asset.versions = versions.map((version) => {
      if (!isRecord(version) || !isRecord(version.content)) return version
      return {
        ...version,
        content: sanitizePromptContent(version.content as PromptContent, sections),
      }
    })
  }

  if (isRecord(asset.content)) {
    asset.content = sanitizePromptContent(asset.content as PromptContent, sections)
  }

  if (!sections.examples) {
    asset.examples = []
  } else if (!sections.media && Array.isArray(asset.examples)) {
    asset.examples = asset.examples.map((example) =>
      isRecord(example)
        ? stripImagesFromPromptExample(example as unknown as PromptExample)
        : example,
    )
  }

  return asset
}

const sanitizeExampleLikeItem = (
  item: unknown,
  sections: FavoriteShareSections,
): unknown => {
  if (!isRecord(item)) return item
  const next = { ...item }
  if (!sections.media) {
    delete next.imageAssetIds
    delete next.inputImageAssetIds
    delete next.images
    delete next.inputImages
  }
  if (!sections.content) {
    delete next.text
    delete next.outputText
    delete next.messages
  }
  return next
}

const sanitizeGardenSnapshot = (
  value: unknown,
  sections: FavoriteShareSections,
): unknown => {
  if (!isRecord(value)) return undefined

  const shouldKeepSnapshot =
    sections.content ||
    sections.media ||
    sections.variables ||
    sections.examples

  if (!shouldKeepSnapshot) return undefined

  const next = cloneJson(value)

  if (!sections.content && isRecord(next.prompt)) {
    if (next.prompt.format === 'messages') {
      next.prompt.messages = []
    } else {
      next.prompt.text = ''
    }
  }

  if (!sections.variables) {
    next.variables = []
  }

  if (isRecord(next.assets)) {
    const assets = { ...next.assets }
    if (!sections.media) {
      delete assets.cover
      assets.showcases = []
    }

    if (!sections.examples) {
      assets.examples = []
    } else if (Array.isArray(assets.examples)) {
      assets.examples = assets.examples.map((item) => sanitizeExampleLikeItem(item, sections))
    }

    next.assets = assets
  }

  if (isRecord(next.meta)) {
    const meta = { ...next.meta }
    if (!sections.description) {
      delete meta.description
      delete meta.source
      delete meta.sourceUrl
      delete meta.license
    }
    if (!sections.tags) {
      delete meta.category
      delete meta.categoryKey
      delete meta.tags
      delete meta.tagKeys
    }
    next.meta = meta
  }

  return next
}

const sanitizeMetadata = (
  metadata: FavoritePrompt['metadata'],
  sections: FavoriteShareSections,
): FavoritePrompt['metadata'] | undefined => {
  if (!isRecord(metadata)) return undefined

  const next = cloneJson(metadata)
  delete next.originalContent

  if (!sections.media) {
    delete next.media
  }

  if (Object.prototype.hasOwnProperty.call(next, 'gardenSnapshot')) {
    const gardenSnapshot = sanitizeGardenSnapshot(next.gardenSnapshot, sections)
    if (gardenSnapshot) {
      next.gardenSnapshot = gardenSnapshot
    } else {
      delete next.gardenSnapshot
    }
  }

  if (Object.prototype.hasOwnProperty.call(next, 'promptAsset')) {
    next.promptAsset = sanitizePromptAsset(next.promptAsset, sections)
  }

  if (isRecord(next.reproducibility)) {
    if (!sections.variables) {
      next.reproducibility.variables = []
    }
    if (!sections.examples) {
      next.reproducibility.examples = []
    } else if (Array.isArray(next.reproducibility.examples)) {
      next.reproducibility.examples = next.reproducibility.examples.map((item) =>
        sanitizeExampleLikeItem(item, sections),
      )
    }
  }

  if (!sections.variables) {
    delete next.variables
  }

  if (!sections.examples) {
    delete next.examples
  } else if (Array.isArray(next.examples)) {
    next.examples = next.examples.map((item) => sanitizeExampleLikeItem(item, sections))
  }

  return Object.keys(next).length > 0 ? next : undefined
}

export const createFavoriteShareFavorite = (
  favorite: FavoritePrompt,
  sections: FavoriteShareSections,
): FavoritePrompt => {
  const next = cloneJson(favorite)
  if (!sections.description) {
    delete next.description
  }
  if (!sections.content) {
    next.content = ''
  }
  if (!sections.tags) {
    next.tags = []
    delete next.category
  }
  next.metadata = sanitizeMetadata(next.metadata, sections)
  return next
}

const createFavoriteShareExportJson = (
  favorite: FavoritePrompt,
): string => JSON.stringify({
  version: '1.0',
  exportDate: new Date().toISOString(),
  favorites: [favorite],
  categories: [],
  tags: [],
})

const bytesToBase64 = (bytes: Uint8Array): string => {
  let binary = ''
  const chunkSize = 0x8000
  for (let index = 0; index < bytes.length; index += chunkSize) {
    const chunk = bytes.subarray(index, index + chunkSize)
    binary += String.fromCharCode(...chunk)
  }
  return globalThis.btoa(binary)
}

const arrayBufferToBase64 = (buffer: ArrayBuffer): string =>
  bytesToBase64(new Uint8Array(buffer))

const base64ToBytes = (value: string): Uint8Array => {
  const binary = globalThis.atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }
  return bytes
}

const uint8ArrayToArrayBuffer = (bytes: Uint8Array): ArrayBuffer => {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

const resolveReadStorageCandidates = (
  services: FavoriteShareBuildOptions['imageStorageServices'],
): Array<Pick<IImageStorageService, 'getImage'>> =>
  (services || []).filter((service): service is Pick<IImageStorageService, 'getImage'> => !!service)

const resolveAssetToDataUrl = async (
  assetId: string,
  services: Array<Pick<IImageStorageService, 'getImage'>>,
): Promise<string | null> => {
  for (const service of services) {
    try {
      const image = await service.getImage(assetId)
      if (image?.data) {
        return `data:${image.metadata.mimeType || 'image/png'};base64,${image.data}`
      }
    } catch (error) {
      console.warn('[favorite-share] Failed to resolve asset:', assetId, error)
    }
  }
  return null
}

const resolveFavoriteShareMediaSources = async (
  favorite: FavoritePrompt,
  sections: FavoriteShareSections,
  services: FavoriteShareBuildOptions['imageStorageServices'],
): Promise<string[]> => {
  if (!sections.media) return []

  const media = parseFavoriteMediaMetadata(favorite)
  if (!media) return []

  const storageCandidates = resolveReadStorageCandidates(services)
  const sources: string[] = []

  if (media.coverUrl) sources.push(media.coverUrl)
  if (media.coverAssetId) {
    const dataUrl = await resolveAssetToDataUrl(media.coverAssetId, storageCandidates)
    if (dataUrl) sources.push(dataUrl)
  }

  for (const assetId of media.assetIds) {
    const dataUrl = await resolveAssetToDataUrl(assetId, storageCandidates)
    if (dataUrl) sources.push(dataUrl)
  }

  sources.push(...media.urls)
  return Array.from(new Set(sources.filter(Boolean)))
}

const resolveFavoriteExampleImageSources = async (
  assetIds: string[],
  urls: string[],
  services: Array<Pick<IImageStorageService, 'getImage'>>,
): Promise<string[]> => {
  const sources: string[] = [...urls]
  for (const assetId of assetIds) {
    const dataUrl = await resolveAssetToDataUrl(assetId, services)
    if (dataUrl) sources.push(dataUrl)
  }
  return Array.from(new Set(sources.filter(Boolean)))
}

const resolveFavoriteShareExampleMedia = async (
  favorite: FavoritePrompt,
  sections: FavoriteShareSections,
  services: FavoriteShareBuildOptions['imageStorageServices'],
): Promise<FavoriteShareBuildResult['exampleMedia']> => {
  if (!sections.examples || !sections.media) return []

  const storageCandidates = resolveReadStorageCandidates(services)
  const reproducibility = parseFavoriteReproducibility(favorite)
  return Promise.all(
    reproducibility.examples.map(async (example) => ({
      outputSources: await resolveFavoriteExampleImageSources(
        example.imageAssetIds,
        example.images,
        storageCandidates,
      ),
      inputSources: await resolveFavoriteExampleImageSources(
        example.inputImageAssetIds,
        example.inputImages,
        storageCandidates,
      ),
    })),
  )
}

export const createFavoriteShareBuildResult = async (
  options: FavoriteShareBuildOptions,
): Promise<FavoriteShareBuildResult> => {
  const sharedFavorite = createFavoriteShareFavorite(options.favorite, options.sections)
  const favoritesJson = createFavoriteShareExportJson(sharedFavorite)
  const favoritePackage = await createFavoriteResourcePackageFromJson({
    favoritesJson,
    imageStorageServices: options.imageStorageServices,
  })
  const packageBase64 = arrayBufferToBase64(await favoritePackage.blob.arrayBuffer())
  const payload: FavoriteSharePayload = {
    schemaVersion: FAVORITE_SHARE_SCHEMA_VERSION,
    format: 'favorite-share',
    createdAt: new Date().toISOString(),
    favoriteTitle: sharedFavorite.title,
    sections: { ...options.sections },
    branding: { ...(options.branding || {}) },
    packageBase64,
  }

  return {
    favorite: sharedFavorite,
    package: favoritePackage,
    payload,
    mediaSources: await resolveFavoriteShareMediaSources(
      sharedFavorite,
      options.sections,
      options.imageStorageServices,
    ),
    exampleMedia: await resolveFavoriteShareExampleMedia(
      sharedFavorite,
      options.sections,
      options.imageStorageServices,
    ),
  }
}

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const escapeScriptJson = (value: unknown): string =>
  JSON.stringify(value).replace(/</g, '\\u003c')

const sectionHtml = (title: string, body: string): string => `
  <section class="section">
    <h2>${escapeHtml(title)}</h2>
    ${body}
  </section>`

const copyablePreHtml = (value: string, copyLabel: string): string => `
  <div class="copyable-block">
    <button type="button" class="copy-button" data-copy-button>${escapeHtml(copyLabel)}</button>
    <pre>${escapeHtml(value)}</pre>
  </div>`

const imageGridHtml = (
  sources: string[],
  alt: string,
  className = 'example-images',
): string => {
  if (sources.length === 0) return ''
  return `
    <div class="${className}">
      ${sources.map((src) => `<img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" />`).join('\n')}
    </div>`
}

const renderShareHtmlBody = (
  result: FavoriteShareBuildResult,
  labels: FavoriteShareLabels,
): string => {
  const { favorite, mediaSources, payload, exampleMedia } = result
  const sections = payload.sections
  const reproducibility = parseFavoriteReproducibility(favorite)
  const promptAsset = getEmbeddedFavoritePromptAsset(favorite)
  const currentVersion = promptAsset?.versions.find((version) => version.id === promptAsset.currentVersionId)
  const content = currentVersion
    ? promptContentToEditableText(currentVersion.content)
    : favorite.content

  const blocks: string[] = []
  const metaChips = [
    favorite.functionMode,
    favorite.optimizationMode,
    favorite.imageSubMode,
  ].filter(Boolean)

  if (sections.media && mediaSources.length > 0) {
    blocks.push(`
      <section class="hero-media">
        ${mediaSources.map((src) => `<img src="${escapeHtml(src)}" alt="${escapeHtml(favorite.title)}" />`).join('\n')}
      </section>
    `)
  }
  if (sections.description && favorite.description) {
    blocks.push(sectionHtml(labels.descriptionTitle, `<p>${escapeHtml(favorite.description)}</p>`))
  }
  if (sections.content && content) {
    blocks.push(sectionHtml(labels.promptTitle, copyablePreHtml(content, labels.copyButton)))
  }
  if (sections.tags && favorite.tags.length > 0) {
    blocks.push(sectionHtml(labels.tagsTitle, `<div class="tags">${favorite.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join('')}</div>`))
  }
  if (metaChips.length > 0) {
    blocks.push(sectionHtml(labels.modeTitle, `<div class="tags tags--mode">${metaChips.map((tag) => `<span>${escapeHtml(tag)}</span>`).join('')}</div>`))
  }
  if (sections.variables && reproducibility.variables.length > 0) {
    blocks.push(sectionHtml(labels.variablesTitle, renderVisualRecipeVariablesHtml(reproducibility.variables, labels.requiredLabel || 'Required')))
  }
  if (sections.examples && reproducibility.examples.length > 0) {
    const recipeMeta = extractVisualRecipeSummary(favorite)
    const outLabel = recipeMeta.hasVideoCover ? (labels.videoCoverLabel || 'Video Cover') : (labels.outputPreviewLabel || 'Output Preview')
    const refLabel = labels.referenceInputLabel || 'Reference Input'
    blocks.push(sectionHtml(labels.examplesTitle, `
      ${reproducibility.examples.map((example, index) => `
        <div class="example">
          <h3>${escapeHtml(labels.exampleTitle(index + 1))}</h3>
          ${example.text ? `<p>${escapeHtml(example.text)}</p>` : ''}
          ${example.description ? `<p class="muted">${escapeHtml(example.description)}</p>` : ''}
          ${example.outputText ? `<p><strong>${escapeHtml(labels.outputTitle)}</strong><br>${escapeHtml(example.outputText)}</p>` : ''}
          ${(exampleMedia[index]?.outputSources || []).length > 0 ? `<span class="recipe-media-label">${escapeHtml(outLabel)}</span>` : ''}
          ${imageGridHtml(exampleMedia[index]?.outputSources || [], labels.exampleOutputAlt(index + 1), 'example-images example-images--output')}
          ${Object.keys(example.parameters).length > 0 ? `<h4>${escapeHtml(labels.inputTitle)}</h4>${copyablePreHtml(JSON.stringify(example.parameters, null, 2), labels.copyButton)}` : ''}
          ${(exampleMedia[index]?.inputSources || []).length > 0 ? `<span class="recipe-media-label">${escapeHtml(refLabel)}</span>` : ''}
          ${imageGridHtml(exampleMedia[index]?.inputSources || [], labels.exampleInputAlt(index + 1), 'example-images example-images--input')}
        </div>
      `).join('')}
    `))
  }
  if (sections.versions && promptAsset && promptAsset.versions.length > 0) {
    blocks.push(sectionHtml(labels.versionsTitle, `
      ${promptAsset.versions.map((version) => `
        <div class="version">
          <h3>${escapeHtml(labels.versionTitle(version.version, version.id === promptAsset.currentVersionId))}</h3>
          ${copyablePreHtml(promptContentToEditableText(version.content), labels.copyButton)}
        </div>
      `).join('')}
    `))
  }
  blocks.push(`
    <section class="import-guide">
      <h2>${escapeHtml(labels.importNoteTitle)}</h2>
      <p>${escapeHtml(labels.htmlImportNoteBody1)}</p>
      <p>${escapeHtml(labels.htmlImportNoteBody2)}</p>
    </section>
  `)
  if (sections.watermark && (payload.branding.projectName || payload.branding.projectUrl)) {
    blocks.push(`<footer>${escapeHtml(payload.branding.projectName || 'Prompt Optimizer')}${payload.branding.projectUrl ? ` · ${escapeHtml(payload.branding.projectUrl)}` : ''}</footer>`)
  }

  return blocks.join('\n')
}

export const createFavoriteShareHtml = async (
  options: HtmlShareOptions,
): Promise<{ blob: Blob; result: FavoriteShareBuildResult }> => {
  const result = await createFavoriteShareBuildResult(options)
  const labels = resolveFavoriteShareLabels(options.labels)
  const html = `<!doctype html>
<html lang="${escapeHtml(labels.htmlLang)}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(result.favorite.title)} - ${escapeHtml(labels.documentTitleSuffix)}</title>
  <style>
    :root {
      color-scheme: light;
      --color-primary: #545bb8;
      --color-primary-hover: #464da8;
      --color-accent: #9b5332;
      --color-background: #eaecef;
      --color-foreground: #1d2331;
      --color-foreground-muted: #556074;
      --color-muted: #e6e9f9;
      --color-muted-hover: #d8ddf6;
      --color-border: #d6dbe6;
      --color-surface: #f5f6f9;
      --color-surface-elevated: #eff1f6;
      --color-accent-surface: #f4eee3;
      --color-accent-border: #d9cbb6;
      --color-accent-foreground: #6e3a21;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", ui-sans-serif, system-ui, sans-serif;
    }
    * { box-sizing: border-box; }
    body { margin: 0; background: var(--color-background); color: var(--color-foreground); -webkit-font-smoothing: antialiased; }
    main { position: relative; width: min(920px, 100%); margin: 0 auto; padding: 36px 20px 52px; }
    header {
      border: 1px solid var(--color-border);
      border-radius: 10px;
      background: var(--color-surface);
      padding: clamp(24px, 4.5vw, 40px);
      box-shadow: 0 1px 2px rgba(20, 26, 40, 0.04);
    }
    .eyebrow {
      display: inline-flex;
      align-items: center;
      min-height: 28px;
      border: 1px solid rgba(84, 91, 184, 0.22);
      border-radius: 999px;
      background: var(--color-muted);
      padding: 0 11px;
      color: var(--color-primary);
      font-size: 12px;
      font-weight: 600;
    }
    h1 { margin: 14px 0 0; max-width: 780px; font-size: clamp(26px, 5vw, 44px); line-height: 1.15; letter-spacing: -0.02em; text-wrap: balance; }
    .meta { margin-top: 12px; color: var(--color-foreground-muted); font-size: 14px; line-height: 1.6; }
    .import-note {
      margin-top: 16px;
      border: 1px solid var(--color-accent-border);
      border-radius: 8px;
      background: var(--color-accent-surface);
      padding: 11px 14px;
      color: var(--color-accent-foreground);
      font-size: 13.5px;
      line-height: 1.55;
    }
    .hero-media {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
      gap: 14px;
      margin-top: 18px;
    }
    .hero-media img {
      display: block;
      width: 100%;
      aspect-ratio: 4 / 3;
      border: 1px solid var(--color-border);
      border-radius: 8px;
      background: var(--color-surface);
      object-fit: cover;
    }
    .section {
      margin-top: 16px;
      border: 1px solid var(--color-border);
      border-radius: 10px;
      background: var(--color-surface);
      padding: clamp(18px, 3vw, 26px);
      box-shadow: 0 1px 2px rgba(20, 26, 40, 0.03);
    }
    h2 { margin: 0 0 12px; color: var(--color-primary); font-size: 13px; font-weight: 700; letter-spacing: 0.03em; text-transform: uppercase; }
    h3 { margin: 16px 0 8px; font-size: 16px; }
    h4 { margin: 14px 0 8px; font-size: 12.5px; color: var(--color-foreground-muted); text-transform: uppercase; letter-spacing: 0.02em; }
    p, li { line-height: 1.7; }
    .muted { color: var(--color-foreground-muted); }
    .copyable-block { position: relative; }
    .copy-button {
      position: absolute;
      top: 10px;
      right: 10px;
      min-height: 28px;
      border: 1px solid rgba(84, 91, 184, 0.24);
      border-radius: 6px;
      background: var(--color-muted);
      color: var(--color-primary);
      padding: 0 10px;
      font: inherit;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .copy-button:hover { background: var(--color-muted-hover); color: var(--color-primary-hover); }
    pre {
      overflow: auto;
      white-space: pre-wrap;
      word-break: break-word;
      border: 1px solid var(--color-border);
      background: var(--color-surface-elevated);
      border-radius: 8px;
      padding: 15px 16px;
      color: var(--color-foreground);
      font-family: "JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 13.5px;
      line-height: 1.65;
    }
    .copyable-block pre { padding-right: 78px; }
    .example {
      margin-top: 12px;
      border-top: 1px solid var(--color-border);
      padding-top: 12px;
    }
    .example:first-child { margin-top: 0; border-top: 0; padding-top: 0; }
    .example-images {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
      gap: 10px;
      margin: 10px 0;
    }
    .example-images img {
      display: block;
      width: 100%;
      aspect-ratio: 1;
      border: 1px solid var(--color-border);
      border-radius: 8px;
      background: var(--color-surface);
      object-fit: cover;
    }
    .example-images--input img { aspect-ratio: 4 / 3; object-fit: contain; }
    .import-guide {
      margin-top: 16px;
      border: 1px solid var(--color-accent-border);
      border-radius: 10px;
      background: var(--color-accent-surface);
      padding: clamp(18px, 3vw, 26px);
      color: var(--color-accent-foreground);
    }
    .import-guide h2 { color: var(--color-accent); }
    .import-guide p { margin: 8px 0 0; }
    .tags { display: flex; flex-wrap: wrap; gap: 8px; }
    .tags span { border: 1px solid rgba(84, 91, 184, 0.22); border-radius: 999px; padding: 5px 11px; background: var(--color-muted); color: var(--color-primary); font-size: 13px; font-weight: 600; }
    .tags--mode span { border-color: var(--color-accent-border); background: var(--color-accent-surface); color: var(--color-accent); }
    footer { margin-top: 22px; color: var(--color-foreground-muted); font-size: 13px; line-height: 1.6; }
    @media (max-width: 520px) {
      main { padding: 20px 12px 32px; }
      header, .section { padding: 18px; }
      .hero-media { grid-template-columns: 1fr; }
    }
    ${buildVisualRecipeCardCss()}
  </style>
</head>
<body>
  <main>
    <header>
      <div class="eyebrow">${escapeHtml(labels.eyebrow)}</div>
      <h1>${escapeHtml(result.favorite.title)}</h1>
      <div class="meta">${escapeHtml(labels.metaPrefix)} · ${escapeHtml(new Date(result.payload.createdAt).toLocaleString(labels.htmlLang))}</div>
      ${renderVisualRecipeHeaderStripHtml(extractVisualRecipeSummary(result.favorite), {
        recipeBadge: labels.recipeBadge || 'Visual Recipe',
        referenceInputLabel: labels.referenceInputLabel || 'Reference Input',
        outputPreviewLabel: labels.outputPreviewLabel || 'Output Preview',
        videoCoverLabel: labels.videoCoverLabel || 'Video Cover',
        modelSpecTitle: labels.modelSpecTitle || 'Model & Specs',
        requiredLabel: labels.requiredLabel || 'Required',
        variablesTitle: labels.variablesTitle,
      }, result.payload.sections.examples)}
      <div class="import-note">${escapeHtml(labels.headerImportNote)}</div>
    </header>
    ${renderShareHtmlBody(result, labels)}
  </main>
  <script id="${FAVORITE_SHARE_HTML_SCRIPT_ID}" type="application/json">${escapeScriptJson(result.payload)}</script>
  <script>
    (function () {
      function fallbackCopy(text) {
        var textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.left = '-9999px';
        document.body.appendChild(textarea);
        textarea.select();
        try {
          document.execCommand('copy');
          return true;
        } catch (error) {
          return false;
        } finally {
          document.body.removeChild(textarea);
        }
      }
      function setButtonText(button, text) {
        var original = button.getAttribute('data-copy-original') || button.textContent || ${JSON.stringify(labels.copyButton)};
        button.setAttribute('data-copy-original', original);
        button.textContent = text;
        window.setTimeout(function () {
          button.textContent = original;
        }, 1200);
      }
      document.addEventListener('click', function (event) {
        var target = event.target;
        if (!(target instanceof HTMLElement) || !target.matches('[data-copy-button]')) return;
        var pre = target.parentElement ? target.parentElement.querySelector('pre') : null;
        var text = pre ? pre.innerText : '';
        if (!text) return;
        var done = function () { setButtonText(target, ${JSON.stringify(labels.copiedButton)}); };
        var fail = function () { fallbackCopy(text) ? done() : setButtonText(target, ${JSON.stringify(labels.copyFailedButton)}); };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(fail);
        } else {
          fail();
        }
      });
    }());
  </script>
</body>
</html>`

  return {
    blob: new Blob([html], { type: 'text/html;charset=utf-8' }),
    result,
  }
}

const ensureCanvas = (canvasFactory?: () => HTMLCanvasElement): HTMLCanvasElement => {
  const canvas = canvasFactory?.() || document.createElement('canvas')
  if (!canvas.getContext) {
    throw new Error('Canvas is not available')
  }
  return canvas
}

const wrapCanvasText = (
  context: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] => {
  const lines: string[] = []
  for (const rawLine of text.split(/\r?\n/)) {
    const words = rawLine.split(/(\s+)/).filter(Boolean)
    let line = ''
    for (const word of words) {
      if (context.measureText(word).width > maxWidth) {
        for (const char of Array.from(word)) {
          const next = `${line}${char}`
          if (line && context.measureText(next).width > maxWidth) {
            lines.push(line.trimEnd())
            line = char
          } else {
            line = next
          }
        }
        continue
      }

      const next = `${line}${word}`
      if (line && context.measureText(next).width > maxWidth) {
        lines.push(line.trimEnd())
        line = word.trimStart()
      } else {
        line = next
      }
    }
    lines.push(line)
  }
  return lines
}

const canvasToPngBlob = (canvas: HTMLCanvasElement): Promise<Blob> =>
  new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob)
      } else {
        reject(new Error('Failed to render PNG share image'))
      }
    }, 'image/png')
  })

const loadCanvasImage = (src: string): Promise<HTMLImageElement | null> =>
  new Promise((resolve) => {
    if (typeof Image === 'undefined') {
      resolve(null)
      return
    }
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => resolve(null)
    image.src = src
  })

const drawImageCover = (
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  x: number,
  y: number,
  width: number,
  height: number,
) => {
  const sourceWidth = image.naturalWidth || image.width
  const sourceHeight = image.naturalHeight || image.height
  if (!sourceWidth || !sourceHeight) return

  const scale = Math.max(width / sourceWidth, height / sourceHeight)
  const cropWidth = width / scale
  const cropHeight = height / scale
  const cropX = (sourceWidth - cropWidth) / 2
  const cropY = (sourceHeight - cropHeight) / 2
  context.drawImage(image, cropX, cropY, cropWidth, cropHeight, x, y, width, height)
}

const loadDataUrlCanvasImages = async (
  sources: string[],
  limit: number,
): Promise<HTMLImageElement[]> =>
  (await Promise.all(
    sources
      .filter((source) => source.startsWith('data:image/'))
      .slice(0, limit)
      .map((source) => loadCanvasImage(source)),
  )).filter((image): image is HTMLImageElement => Boolean(image))

export const createFavoriteSharePng = async (
  options: PngShareOptions,
): Promise<{ blob: Blob; result: FavoriteShareBuildResult }> => {
  const result = await createFavoriteShareBuildResult(options)
  const labels = resolveFavoriteShareLabels(options.labels)
  const canvas = ensureCanvas(options.canvasFactory)
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D context is not available')

  const width = 1080
  const padding = 64
  const maxWidth = width - padding * 2
  const sections = result.payload.sections
  const previewImages = sections.media
    ? await loadDataUrlCanvasImages(result.mediaSources, 3)
    : []
  const examplePreviewImages = sections.media && sections.examples
    ? await Promise.all(
        result.exampleMedia.slice(0, 4).map(async (media) => ({
          inputs: await loadDataUrlCanvasImages(media.inputSources, 2),
          outputs: await loadDataUrlCanvasImages(media.outputSources, 2),
        })),
      )
    : []
  const recipeSummary = extractVisualRecipeSummary(result.favorite)
  const pngBadges = [
    recipeSummary.isRecipe ? (labels.recipeBadge || 'Visual Recipe') : '',
    recipeSummary.modeLabel,
    recipeSummary.variables.length > 0 ? `{{}} × ${recipeSummary.variables.length}` : '',
    ...(sections.examples ? recipeSummary.modelSpecs.slice(0, 2) : []),
  ].filter(Boolean)
  const reproducibility = parseFavoriteReproducibility(result.favorite)
  const promptAsset = getEmbeddedFavoritePromptAsset(result.favorite)
  const currentVersion = promptAsset?.versions.find((version) => version.id === promptAsset.currentVersionId)
  const content = currentVersion
    ? promptContentToEditableText(currentVersion.content)
    : result.favorite.content
  const modeText = [
    result.favorite.functionMode,
    result.favorite.optimizationMode,
    result.favorite.imageSubMode,
  ].filter(Boolean).join(' / ')
  const watermarkText = sections.watermark
    ? [result.payload.branding.projectName, result.payload.branding.projectUrl].filter(Boolean).join(' · ')
    : ''
  const blocks: Array<{
    label: string
    text: string
    tone?: 'blue' | 'amber'
    images?: HTMLImageElement[]
  }> = []

  if (sections.description && result.favorite.description) {
    blocks.push({ label: labels.descriptionTitle, text: result.favorite.description, tone: 'amber' })
  }
  if (sections.content && content) {
    blocks.push({ label: labels.promptTitle, text: content, tone: 'blue' })
  }
  if (sections.tags && result.favorite.tags.length > 0) {
    blocks.push({ label: labels.tagsTitle, text: result.favorite.tags.map((tag) => `#${tag}`).join('  ') })
  }
  if (modeText) {
    blocks.push({ label: labels.modeTitle, text: modeText })
  }
  if (sections.variables && reproducibility.variables.length > 0) {
    blocks.push({
      label: labels.variablesTitle,
      text: reproducibility.variables
        .slice(0, 8)
        .map((variable) => `${variable.name}${variable.defaultValue ? ` = ${variable.defaultValue}` : ''}`)
        .join('\n'),
    })
  }
  if (sections.examples && reproducibility.examples.length > 0) {
    reproducibility.examples.slice(0, 4).forEach((example, index) => {
      const parameterCount = Object.keys(example.parameters).length
      const outputImageCount = example.imageAssetIds.length + example.images.length
      const inputImageCount = example.inputImageAssetIds.length + example.inputImages.length
      const summary = [
        parameterCount ? labels.parameterSummary(parameterCount) : '',
        outputImageCount ? labels.outputImageSummary(outputImageCount) : '',
        inputImageCount ? labels.inputImageSummary(inputImageCount) : '',
      ].filter(Boolean).join(' · ')
      const description = example.description || example.text
      blocks.push({
        label: labels.exampleTitle(index + 1),
        text: [summary, description].filter(Boolean).join('\n'),
        images: [...(examplePreviewImages[index]?.inputs || []), ...(examplePreviewImages[index]?.outputs || [])],
      })
    })
  }
  if (sections.versions && promptAsset && promptAsset.versions.length > 0) {
    blocks.push({
      label: labels.versionsTitle,
      text: promptAsset.versions
        .slice(0, 6)
        .map((version) => labels.versionTitle(version.version, version.id === promptAsset.currentVersionId))
        .join('\n'),
    })
  }
  blocks.push({
    label: labels.importNoteTitle,
    text: labels.pngImportNoteText,
    tone: 'amber',
  })

  context.font = '700 56px sans-serif'
  const titleLines = wrapCanvasText(context, result.favorite.title, maxWidth)
  const measuredBlocks: Array<{
    label: string
    lines: string[]
    tone?: 'blue' | 'amber'
    images: HTMLImageElement[]
    imageHeight: number
    height: number
  }> = []
  const mediaHeight = previewImages.length > 0 ? 236 : 0
  const badgeRowsHeight = pngBadges.length > 0 ? 60 : 0
  let height = padding + 36 + titleLines.length * 72 + badgeRowsHeight + 32 + mediaHeight
  for (const block of blocks) {
    context.font = '400 25px sans-serif'
    const lines = wrapCanvasText(context, block.text, maxWidth - 48)
    const imageHeight = block.images && block.images.length > 0 ? 154 : 0
    const imageGap = imageHeight > 0 && lines.length > 0 ? 18 : 0
    const blockHeight = 76 + lines.length * 38 + imageGap + imageHeight
    measuredBlocks.push({
      label: block.label,
      lines,
      tone: block.tone,
      images: block.images || [],
      imageHeight,
      height: blockHeight,
    })
    height += blockHeight + 18
  }
  if (watermarkText) height += 46
  height += padding

  canvas.width = width
  canvas.height = Math.max(760, Math.ceil(height))
  context.fillStyle = '#eaecef'
  context.fillRect(0, 0, canvas.width, canvas.height)

  context.fillStyle = '#d6dbe6'
  context.fillRect(0, 0, canvas.width, 14)
  context.fillStyle = '#545bb8'
  context.fillRect(0, 0, 280, 14)
  context.fillStyle = '#9b5332'
  context.fillRect(280, 0, 140, 14)

  let y = padding
  context.fillStyle = '#e6e9f9'
  context.fillRect(padding, y, 328, 42)
  context.font = '700 20px sans-serif'
  context.fillStyle = '#545bb8'
  context.fillText(labels.pngHeaderBadge, padding + 18, y + 28)
  y += 82

  context.font = '700 56px sans-serif'
  context.fillStyle = '#1d2331'
  for (const line of titleLines) {
    context.fillText(line, padding, y)
    y += 72
  }
  if (pngBadges.length > 0) {
    y = drawRecipePngBadgeRow(context, pngBadges, padding, y - 16, maxWidth)
  }
  y += 20

  if (previewImages.length > 0) {
    const gap = 16
    const imageWidth = (maxWidth - gap * (previewImages.length - 1)) / previewImages.length
    const imageHeight = 210
    previewImages.forEach((image, index) => {
      const x = padding + index * (imageWidth + gap)
      context.fillStyle = '#f5f6f9'
      context.fillRect(x, y, imageWidth, imageHeight)
      drawImageCover(context, image, x, y, imageWidth, imageHeight)
    })
    y += imageHeight + 26
  }

  for (const block of measuredBlocks) {
    context.fillStyle = '#f5f6f9'
    context.fillRect(padding, y, maxWidth, block.height)
    context.fillStyle = block.tone === 'amber' ? '#9b5332' : '#545bb8'
    context.fillRect(padding, y, 6, block.height)
    context.font = '800 20px sans-serif'
    context.fillStyle = block.tone === 'amber' ? '#9b5332' : '#545bb8'
    context.fillText(block.label.toUpperCase(), padding + 28, y + 34)
    context.font = '400 25px sans-serif'
    context.fillStyle = '#1d2331'
    let lineY = y + 76
    for (const line of block.lines) {
      context.fillText(line, padding + 28, lineY)
      lineY += 38
    }
    if (block.images.length > 0) {
      const imageY = lineY + (block.lines.length > 0 ? 8 : 0)
      const gap = 12
      const maxImageCount = Math.min(block.images.length, 3)
      const imageWidth = Math.min(180, (maxWidth - 56 - gap * (maxImageCount - 1)) / maxImageCount)
      block.images.slice(0, 3).forEach((image, index) => {
        const imageX = padding + 28 + index * (imageWidth + gap)
        context.fillStyle = '#eff1f6'
        context.fillRect(imageX, imageY, imageWidth, block.imageHeight)
        drawImageCover(context, image, imageX, imageY, imageWidth, block.imageHeight)
      })
    }
    y += block.height + 18
  }

  if (watermarkText) {
    context.font = '500 20px sans-serif'
    context.fillStyle = '#556074'
    context.fillText(watermarkText, padding, y + 28)
  }

  const rendered = await canvasToPngBlob(canvas)
  const pngBytes = new Uint8Array(await rendered.arrayBuffer())
  const payloadText = JSON.stringify(result.payload)
  const withMetadata = insertPngInternationalTextChunk(pngBytes, FAVORITE_SHARE_PNG_TEXT_KEYWORD, payloadText)
  return {
    blob: new Blob([uint8ArrayToArrayBuffer(withMetadata)], { type: 'image/png' }),
    result,
  }
}

const parseSharePayload = (value: string): FavoriteSharePayload => {
  const parsed = JSON.parse(value) as unknown
  if (
    !isRecord(parsed) ||
    parsed.schemaVersion !== FAVORITE_SHARE_SCHEMA_VERSION ||
    parsed.format !== 'favorite-share' ||
    typeof parsed.packageBase64 !== 'string'
  ) {
    throw new Error('Invalid favorite share payload')
  }
  return parsed as FavoriteSharePayload
}

export const readFavoriteSharePackage = (
  input: ArrayBuffer | Uint8Array | string,
): Uint8Array => {
  if (typeof input === 'string') {
    const parser = new DOMParser()
    const document = parser.parseFromString(input, 'text/html')
    const script = document.getElementById(FAVORITE_SHARE_HTML_SCRIPT_ID)
    if (!script?.textContent) {
      throw new Error('This HTML file does not contain Prompt Optimizer favorite share data')
    }
    return base64ToBytes(parseSharePayload(script.textContent).packageBase64)
  }

  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input)
  const chunk = readPngTextChunk(bytes, FAVORITE_SHARE_PNG_TEXT_KEYWORD)
  if (!chunk) {
    throw new Error('This PNG file does not contain Prompt Optimizer favorite share data. Use the original exported PNG file; screenshots or compressed images cannot be imported.')
  }
  return base64ToBytes(parseSharePayload(chunk).packageBase64)
}

export const looksLikeFavoriteShareHtml = (
  fileName: string | undefined,
  text: string,
): boolean => {
  const normalizedName = String(fileName || '').toLowerCase()
  return (
    normalizedName.endsWith('.html') ||
    normalizedName.endsWith('.htm') ||
    text.includes(FAVORITE_SHARE_HTML_SCRIPT_ID)
  ) && text.includes(FAVORITE_SHARE_SCHEMA_VERSION)
}

export const looksLikeFavoriteSharePng = (
  fileName: string | undefined,
  bytes: Uint8Array,
): boolean => {
  const normalizedName = String(fileName || '').toLowerCase()
  return (normalizedName.endsWith('.png') || isPng(bytes)) && readPngTextChunk(bytes, FAVORITE_SHARE_PNG_TEXT_KEYWORD) !== null
}
