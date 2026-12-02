import chooseWorkspaceZh from '../../../../mkdocs/docs/zh/user/choose-workspace.md?raw'
import chooseWorkspaceEn from '../../../../mkdocs/docs/en/user/choose-workspace.md?raw'
import testingEvaluationZh from '../../../../mkdocs/docs/zh/user/testing-evaluation.md?raw'
import testingEvaluationEn from '../../../../mkdocs/docs/en/user/testing-evaluation.md?raw'

export type DocHelpTopic = 'choose-workspace' | 'testing-evaluation'
export type DocHelpLocale = 'zh' | 'en'

export interface ParsedSiteDoc {
  title: string
  bodyMarkdown: string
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

/**
 * Generic MkDocs-to-UI parser:
 * - Extracts the leading `# H1` so modal headers use the doc's own title without duplicating it in the body
 * - Strips MkDocs heading anchor attributes `{#...}`
 * - Converts `!!! type "Title"` admonitions to standard blockquotes
 * - Rewrites relative `.md` links and asset paths to absolute `DOCS_BASE_URL` URLs
 */
export const parseSiteDocMarkdown = (
  raw: string,
  currentDocPath: string,
  locale: DocHelpLocale,
): { title: string; bodyMarkdown: string } => {
  const normalized = raw.replace(/\r\n/g, '\n')
  const lines = normalized.split('\n')
  const transformed: string[] = []

  let extractedTitle = ''
  let seenNonEmptyLine = false
  let inAdmonition = false

  for (const line of lines) {
    const admonitionMatch = line.match(/^!!!\s+\w+(?:\s+"([^"]*)")?\s*$/)
    if (admonitionMatch) {
      seenNonEmptyLine = true
      inAdmonition = true
      const title = admonitionMatch[1]?.trim()
      if (title) transformed.push(`> **${title}**`)
      continue
    }

    if (inAdmonition) {
      if (line.startsWith('    ')) {
        transformed.push(`> ${line.slice(4)}`)
        continue
      }
      if (line.trim() === '') {
        transformed.push('')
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

    transformed.push(cleanedLine)
  }

  const bodyMarkdown = transformed
    .join('\n')
    .replace(/^\n+/, '')
    .replace(/(!?\[[^\]]*\]\()([^)\s]+)(\))/g, (_match, prefix: string, href: string, suffix: string) => {
      return `${prefix}${resolveRelativeDocHref(href, currentDocPath, locale)}${suffix}`
    })

  return {
    title: extractedTitle,
    bodyMarkdown,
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
  const { title, bodyMarkdown } = parseSiteDocMarkdown(entry.content[locale], entry.docPath, locale)
  return {
    title,
    bodyMarkdown,
    url: getSiteDocUrl(topic, rawLocale),
  }
}

export const getSiteDocMarkdown = (topic: DocHelpTopic, rawLocale?: string): string =>
  getSiteDoc(topic, rawLocale).bodyMarkdown
