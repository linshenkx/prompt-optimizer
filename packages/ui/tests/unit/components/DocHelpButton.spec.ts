import { describe, expect, it } from 'vitest'
import {
  DOCS_BASE_URL,
  getSiteDoc,
  getSiteDocMarkdown,
  getSiteDocUrl,
  normalizeDocHelpLocale,
  parseSiteDocMarkdown,
} from '../../../src/docs/site-docs'

describe('site-docs helper', () => {
  it('normalizes locales to zh or en', () => {
    expect(normalizeDocHelpLocale('zh-CN')).toBe('zh')
    expect(normalizeDocHelpLocale('zh-TW')).toBe('zh')
    expect(normalizeDocHelpLocale('en-US')).toBe('en')
    expect(normalizeDocHelpLocale('')).toBe('zh')
  })

  it('builds locale-aware docs URLs from shared DOCS_BASE_URL', () => {
    expect(getSiteDocUrl('choose-workspace', 'zh-CN')).toBe(
      `${DOCS_BASE_URL}/user/choose-workspace/`,
    )
    expect(getSiteDocUrl('choose-workspace', 'en-US')).toBe(
      `${DOCS_BASE_URL}/en/user/choose-workspace/`,
    )
    expect(getSiteDocUrl('testing-evaluation', 'zh-TW')).toBe(
      `${DOCS_BASE_URL}/user/testing-evaluation/`,
    )
  })

  it('extracts leading H1 as modal title without duplicating it in body, and rewrites links/admonitions', () => {
    const raw = [
      '# Title {#top}',
      '',
      '!!! warning "Notice"',
      '    Read [Quick Start](quick-start.md) and [Models](../basic/models.md#model-types).',
      '',
      '## Section {#sec}',
      '',
      '![Shot](../assets/images/demo.jpg)',
    ].join('\n')

    const zhDoc = parseSiteDocMarkdown(raw, 'user/choose-workspace.md', 'zh')
    expect(zhDoc.title).toBe('Title')
    expect(zhDoc.bodyMarkdown).not.toMatch(/^#\s+Title/m)
    expect(zhDoc.bodyMarkdown).toContain('## Section\n')
    expect(zhDoc.bodyMarkdown).not.toContain('{#sec}')
    expect(zhDoc.bodyMarkdown).toContain('> **Notice**')
    expect(zhDoc.bodyMarkdown).toContain(`[Quick Start](${DOCS_BASE_URL}/user/quick-start/)`)
    expect(zhDoc.bodyMarkdown).toContain(`[Models](${DOCS_BASE_URL}/basic/models/#model-types)`)
    expect(zhDoc.bodyMarkdown).toContain(`![Shot](${DOCS_BASE_URL}/assets/images/demo.jpg)`)

    const enDoc = parseSiteDocMarkdown(raw, 'user/choose-workspace.md', 'en')
    expect(enDoc.title).toBe('Title')
    expect(enDoc.bodyMarkdown).toContain(`[Quick Start](${DOCS_BASE_URL}/en/user/quick-start/)`)
    expect(enDoc.bodyMarkdown).toContain(`[Models](${DOCS_BASE_URL}/en/basic/models/#model-types)`)
  })

  it('loads unified mkdocs source markdown including merged compare-evaluation guidance', () => {
    const zhWorkspace = getSiteDoc('choose-workspace', 'zh-CN')
    const zhTesting = getSiteDoc('testing-evaluation', 'zh-CN')
    const enTesting = getSiteDocMarkdown('testing-evaluation', 'en-US')

    expect(zhWorkspace.title).toBe('选择工作区')
    expect(zhWorkspace.bodyMarkdown).toContain('用户提示词工作区')
    expect(zhWorkspace.bodyMarkdown).not.toMatch(/^#\s+选择工作区/m)

    expect(zhTesting.title).toBe('测试与评估')
    expect(zhTesting.bodyMarkdown).toContain('对比评估的角色设置与列数配法')
    expect(zhTesting.bodyMarkdown).not.toMatch(/^#\s+测试与评估/m)

    expect(enTesting).toContain('Compare Evaluation roles and column setups')
    expect(enTesting).toContain(`${DOCS_BASE_URL}/en/user/quick-start/`)
  })
})
