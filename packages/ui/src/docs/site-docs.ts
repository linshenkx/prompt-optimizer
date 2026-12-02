import chooseWorkspaceZh from '../../../../mkdocs/docs/zh/user/choose-workspace.md?raw'
import chooseWorkspaceEn from '../../../../mkdocs/docs/en/user/choose-workspace.md?raw'
import testingEvaluationZh from '../../../../mkdocs/docs/zh/user/testing-evaluation.md?raw'
import testingEvaluationEn from '../../../../mkdocs/docs/en/user/testing-evaluation.md?raw'
import modelsZh from '../../../../mkdocs/docs/zh/basic/models.md?raw'
import modelsEn from '../../../../mkdocs/docs/en/basic/models.md?raw'
import templatesZh from '../../../../mkdocs/docs/zh/basic/templates.md?raw'
import templatesEn from '../../../../mkdocs/docs/en/basic/templates.md?raw'
import variablesZh from '../../../../mkdocs/docs/zh/advanced/variables.md?raw'
import variablesEn from '../../../../mkdocs/docs/en/advanced/variables.md?raw'
import contextZh from '../../../../mkdocs/docs/zh/advanced/context.md?raw'
import contextEn from '../../../../mkdocs/docs/en/advanced/context.md?raw'
import arenaZh from '../../../../mkdocs/docs/zh/advanced/arena.md?raw'
import arenaEn from '../../../../mkdocs/docs/en/advanced/arena.md?raw'
import dataZh from '../../../../mkdocs/docs/zh/basic/data.md?raw'
import dataEn from '../../../../mkdocs/docs/en/basic/data.md?raw'
import text2imageWorkspaceZh from '../../../../mkdocs/docs/zh/image/text2image-workspace.md?raw'
import text2imageWorkspaceEn from '../../../../mkdocs/docs/en/image/text2image-workspace.md?raw'
import image2imageWorkspaceZh from '../../../../mkdocs/docs/zh/image/image2image-workspace.md?raw'
import image2imageWorkspaceEn from '../../../../mkdocs/docs/en/image/image2image-workspace.md?raw'
import multiimageWorkspaceZh from '../../../../mkdocs/docs/zh/image/multiimage-workspace.md?raw'
import multiimageWorkspaceEn from '../../../../mkdocs/docs/en/image/multiimage-workspace.md?raw'
import videoWorkspaceZh from '../../../../mkdocs/docs/zh/video/video-workspace.md?raw'
import videoWorkspaceEn from '../../../../mkdocs/docs/en/video/video-workspace.md?raw'

export type DocHelpTopic =
  | 'choose-workspace'
  | 'testing-evaluation'
  | 'models'
  | 'templates'
  | 'variables'
  | 'context'
  | 'arena'
  | 'data'
  | 'text2image-workspace'
  | 'image2image-workspace'
  | 'multiimage-workspace'
  | 'video-workspace'
export type DocHelpLocale = 'zh' | 'en'

export interface ParsedSiteDoc {
  title: string
  summaryMarkdown: string
  bodyMarkdown: string
  hasDetails: boolean
  url: string
}

const rawEnvDocsOrigin =
  typeof import.meta !== 'undefined' && import.meta.env?.VITE_DOCS_BASE_URL
    ? String(import.meta.env.VITE_DOCS_BASE_URL).trim()
    : ''

export const DOCS_BASE_URL = (rawEnvDocsOrigin || 'https://docs.always200.com').replace(/\/+$/, '')

interface SiteDocEntry {
  docPath: string
  content: Record<DocHelpLocale, string>
}

const SITE_DOCS: Record<DocHelpTopic, SiteDocEntry> = {
  'choose-workspace': {
    docPath: 'user/choose-workspace.md',
    content: {
      zh: chooseWorkspaceZh,
      en: chooseWorkspaceEn,
    },
  },
  'testing-evaluation': {
    docPath: 'user/testing-evaluation.md',
    content: {
      zh: testingEvaluationZh,
      en: testingEvaluationEn,
    },
  },
  models: {
    docPath: 'basic/models.md',
    content: {
      zh: modelsZh,
      en: modelsEn,
    },
  },
  templates: {
    docPath: 'basic/templates.md',
    content: {
      zh: templatesZh,
      en: templatesEn,
    },
  },
  variables: {
    docPath: 'advanced/variables.md',
    content: {
      zh: variablesZh,
      en: variablesEn,
    },
  },
  context: {
    docPath: 'advanced/context.md',
    content: {
      zh: contextZh,
      en: contextEn,
    },
  },
  arena: {
    docPath: 'advanced/arena.md',
    content: {
      zh: arenaZh,
      en: arenaEn,
    },
  },
  data: {
    docPath: 'basic/data.md',
    content: {
      zh: dataZh,
      en: dataEn,
    },
  },
  'text2image-workspace': {
    docPath: 'image/text2image-workspace.md',
    content: {
      zh: text2imageWorkspaceZh,
      en: text2imageWorkspaceEn,
    },
  },
  'image2image-workspace': {
    docPath: 'image/image2image-workspace.md',
    content: {
      zh: image2imageWorkspaceZh,
      en: image2imageWorkspaceEn,
    },
  },
  'multiimage-workspace': {
    docPath: 'image/multiimage-workspace.md',
    content: {
      zh: multiimageWorkspaceZh,
      en: multiimageWorkspaceEn,
    },
  },
  'video-workspace': {
    docPath: 'video/video-workspace.md',
    content: {
      zh: videoWorkspaceZh,
      en: videoWorkspaceEn,
    },
  },
}

export const normalizeDocHelpLocale = (rawLocale?: string): DocHelpLocale => {
  const normalized = String(rawLocale || 'zh-CN').toLowerCase()
  return normalized.startsWith('zh') ? 'zh' : 'en'
}

const getLocalePrefix = (locale: DocHelpLocale): string => (locale === 'en' ? '/en/' : '/')

const resolveRelativeDocHref = (href: string, currentDocPath: string, locale: DocHelpLocale): string => {
  if (/^(?:https?:|mailto:|#)/i.test(href)) return href

  const [rawTarget, hash = ''] = href.split('#')
  const baseUrl = new URL(currentDocPath, `${DOCS_BASE_URL}${getLocalePrefix(locale)}`)
  const resolved = new URL(rawTarget, baseUrl)

  if (resolved.pathname.endsWith('.md')) {
    resolved.pathname = resolved.pathname.replace(/(?:\/index)?\.md$/i, '/')
  }
  if (hash) {
    resolved.hash = `#${hash}`
  }
  return resolved.toString()
}

const MORE_MARKER_RE = /^\s*<!--\s*more\s*-->\s*$/i

const finalizeMarkdown = (lines: string[], currentDocPath: string, locale: DocHelpLocale): string =>
  lines
    .join('\n')
    .replace(/^\n+/, '')
    .replace(/\n+$/, '')
    .replace(/(!?\[[^\]]*\]\()([^)\s]+)(\))/g, (_match, prefix: string, href: string, suffix: string) => {
      return `${prefix}${resolveRelativeDocHref(href, currentDocPath, locale)}${suffix}`
    })

/**
 * Generic MkDocs-to-UI parser:
 * - Extracts the leading `# H1` so modal headers use the doc's own title without duplicating it in the body
 * - Splits optional `<!-- more -->` summary divider so in-app modals show a 10-second quick card by default
 * - Strips MkDocs heading anchor attributes `{#...}`
 * - Converts `!!! type "Title"` admonitions to standard blockquotes
 * - Rewrites relative `.md` links and asset paths to absolute `DOCS_BASE_URL` URLs
 */
export const parseSiteDocMarkdown = (
  raw: string,
  currentDocPath: string,
  locale: DocHelpLocale,
): { title: string; summaryMarkdown: string; bodyMarkdown: string; hasDetails: boolean } => {
  const normalized = raw.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')
  const summaryLines: string[] = []
  const detailLines: string[] = []

  let extractedTitle = ''
  let seenNonEmptyLine = false
  let inAdmonition = false
  let seenMoreMarker = false

  const pushLine = (line: string) => {
    if (seenMoreMarker) {
      detailLines.push(line)
    } else {
      summaryLines.push(line)
    }
  }

  for (const line of lines) {
    if (!inAdmonition && MORE_MARKER_RE.test(line)) {
      if (!seenMoreMarker) {
        seenMoreMarker = true
      }
      continue
    }

    const admonitionMatch = line.match(/^!!!\s+\w+(?:\s+"([^"]*)")?\s*$/)
    if (admonitionMatch) {
      seenNonEmptyLine = true
      inAdmonition = true
      const title = admonitionMatch[1]?.trim()
      if (title) pushLine(`> **${title}**`)
      continue
    }

    if (inAdmonition) {
      if (line.startsWith('    ')) {
        pushLine(`> ${line.slice(4)}`)
        continue
      }
      if (line.trim() === '') {
        pushLine('')
        inAdmonition = false
        continue
      }
      inAdmonition = false
    }

    const cleanedLine = line.replace(/^(#{1,6}\s+.*?)\s+\{#[^}]+\}\s*$/, '$1')

    if (!seenNonEmptyLine) {
      if (cleanedLine.trim() === '') continue
      seenNonEmptyLine = true
      const h1Match = cleanedLine.match(/^#\s+(.+?)\s*$/)
      if (h1Match) {
        extractedTitle = h1Match[1].trim()
        continue
      }
    }

    pushLine(cleanedLine)
  }

  const summaryMarkdown = finalizeMarkdown(summaryLines, currentDocPath, locale)
  const detailMarkdown = finalizeMarkdown(detailLines, currentDocPath, locale)
  const hasDetails = seenMoreMarker && summaryMarkdown.length > 0 && detailMarkdown.length > 0
  const bodyMarkdown = hasDetails
    ? `${summaryMarkdown}\n\n${detailMarkdown}`
    : (summaryMarkdown || detailMarkdown)

  return {
    title: extractedTitle,
    summaryMarkdown: hasDetails ? summaryMarkdown : bodyMarkdown,
    bodyMarkdown,
    hasDetails,
  }
}

export const formatSiteDocMarkdown = (
  raw: string,
  currentDocPath: string,
  locale: DocHelpLocale,
): string => parseSiteDocMarkdown(raw, currentDocPath, locale).bodyMarkdown

export const getSiteDocUrl = (topic: DocHelpTopic, rawLocale?: string): string => {
  const locale = normalizeDocHelpLocale(rawLocale)
  const entry = SITE_DOCS[topic]
  const pagePath = entry.docPath.replace(/(?:\/index)?\.md$/i, '/')
  return `${DOCS_BASE_URL}${getLocalePrefix(locale)}${pagePath}`
}

export const getSiteDoc = (topic: DocHelpTopic, rawLocale?: string): ParsedSiteDoc => {
  const locale = normalizeDocHelpLocale(rawLocale)
  const entry = SITE_DOCS[topic]
  const { title, summaryMarkdown, bodyMarkdown, hasDetails } = parseSiteDocMarkdown(
    entry.content[locale],
    entry.docPath,
    locale,
  )
  return {
    title,
    summaryMarkdown,
    bodyMarkdown,
    hasDetails,
    url: getSiteDocUrl(topic, rawLocale),
  }
}

export const getSiteDocMarkdown = (topic: DocHelpTopic, rawLocale?: string): string =>
  getSiteDoc(topic, rawLocale).bodyMarkdown
