import { describe, expect, it } from 'vitest'
import {
  DOCS_BASE_URL,
  getSiteDoc,
  getSiteDocMarkdown,
  getSiteDocUrl,
  normalizeDocHelpLocale,
  parseSiteDocMarkdown,
  type DocHelpTopic,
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

  it('extracts leading H1, splits <!-- more --> quick-card summary, and rewrites links/admonitions', () => {
    const raw = [
      '# Title {#top}',
      '',
      'Quick summary with [Quick Start](quick-start.md).',
      '',
      '<!-- more -->',
      '',
      '!!! warning "Notice"',
      '    Read [Models](../basic/models.md#model-types).',
      '',
      '## Section {#sec}',
      '',
      '![Shot](../assets/images/demo.jpg)',
    ].join('\n')

    const zhDoc = parseSiteDocMarkdown(raw, 'user/choose-workspace.md', 'zh')
    expect(zhDoc.title).toBe('Title')
    expect(zhDoc.hasDetails).toBe(true)
    expect(zhDoc.summaryMarkdown).toBe(
      `Quick summary with [Quick Start](${DOCS_BASE_URL}/user/quick-start/).`,
    )
    expect(zhDoc.summaryMarkdown).not.toContain('<!-- more -->')
    expect(zhDoc.bodyMarkdown).not.toContain('<!-- more -->')
    expect(zhDoc.bodyMarkdown).not.toMatch(/^#\s+Title/m)
    expect(zhDoc.bodyMarkdown).toContain('## Section\n')
    expect(zhDoc.bodyMarkdown).not.toContain('{#sec}')
    expect(zhDoc.bodyMarkdown).toContain('> **Notice**')
    expect(zhDoc.bodyMarkdown).toContain(`[Quick Start](${DOCS_BASE_URL}/user/quick-start/)`)
    expect(zhDoc.bodyMarkdown).toContain(`[Models](${DOCS_BASE_URL}/basic/models/#model-types)`)
    expect(zhDoc.bodyMarkdown).toContain(`![Shot](${DOCS_BASE_URL}/assets/images/demo.jpg)`)

    const enDoc = parseSiteDocMarkdown(raw, 'user/choose-workspace.md', 'en')
    expect(enDoc.title).toBe('Title')
    expect(enDoc.hasDetails).toBe(true)
    expect(enDoc.summaryMarkdown).toContain(`[Quick Start](${DOCS_BASE_URL}/en/user/quick-start/)`)
    expect(enDoc.bodyMarkdown).toContain(`[Models](${DOCS_BASE_URL}/en/basic/models/#model-types)`)

    const simpleDoc = parseSiteDocMarkdown('# Plain\n\nBody only.', 'user/plain.md', 'zh')
    expect(simpleDoc.hasDetails).toBe(false)
    expect(simpleDoc.summaryMarkdown).toBe('Body only.')
    expect(simpleDoc.bodyMarkdown).toBe('Body only.')
  })

  it('loads unified mkdocs source markdown including plain compare-evaluation guidance', () => {
    const zhWorkspace = getSiteDoc('choose-workspace', 'zh-CN')
    const zhTesting = getSiteDoc('testing-evaluation', 'zh-CN')
    const enTesting = getSiteDocMarkdown('testing-evaluation', 'en-US')

    expect(zhWorkspace.title).toBe('选择工作区')
    expect(zhWorkspace.hasDetails).toBe(true)
    expect(zhWorkspace.bodyMarkdown).toContain('用户提示词工作区')
    expect(zhWorkspace.bodyMarkdown).not.toMatch(/^#\s+选择工作区/m)

    expect(zhTesting.title).toBe('测试与评估')
    expect(zhTesting.hasDetails).toBe(true)
    expect(zhTesting.summaryMarkdown.length).toBeLessThan(zhTesting.bodyMarkdown.length)
    expect(zhTesting.bodyMarkdown).toContain('对比评估的 4 种测试列角色')
    expect(zhTesting.bodyMarkdown).toContain('参考标杆')
    expect(zhTesting.bodyMarkdown).not.toMatch(/^#\s+测试与评估/m)

    expect(enTesting).toContain('The 4 Column Roles in Compare Evaluation')
    expect(enTesting).toContain('Reference Benchmark')
    expect(enTesting).toContain(`${DOCS_BASE_URL}/en/user/quick-start/`)
  })

  it('loads all 12 registered doc help topics in zh-CN and en-US with quick-card summaries', () => {
    const topics: DocHelpTopic[] = [
      'choose-workspace',
      'testing-evaluation',
      'models',
      'templates',
      'variables',
      'context',
      'arena',
      'data',
      'text2image-workspace',
      'image2image-workspace',
      'multiimage-workspace',
      'video-workspace',
    ]

    for (const topic of topics) {
      for (const locale of ['zh-CN', 'en-US'] as const) {
        const doc = getSiteDoc(topic, locale)
        expect(doc.title.trim().length, `${topic} (${locale}) title`).toBeGreaterThan(0)
        expect(doc.summaryMarkdown.trim().length, `${topic} (${locale}) summary`).toBeGreaterThan(0)
        expect(doc.bodyMarkdown.trim().length, `${topic} (${locale}) body`).toBeGreaterThan(0)
        expect(doc.hasDetails, `${topic} (${locale}) hasDetails`).toBe(true)
        expect(
          doc.summaryMarkdown.length,
          `${topic} (${locale}) summary shorter than body`,
        ).toBeLessThan(doc.bodyMarkdown.length)
        expect(doc.summaryMarkdown, `${topic} (${locale}) marker leaked`).not.toContain('<!-- more -->')
        expect(doc.bodyMarkdown, `${topic} (${locale}) marker leaked`).not.toContain('<!-- more -->')
        expect(doc.bodyMarkdown, `${topic} (${locale}) leading H1`).not.toMatch(/^#\s+/m)
        expect(doc.url.startsWith(`${DOCS_BASE_URL}/`), `${topic} (${locale}) url`).toBe(true)
        if (locale === 'en-US') {
          expect(doc.url.startsWith(`${DOCS_BASE_URL}/en/`), `${topic} (${locale}) en prefix`).toBe(true)
        }
      }
    }

    const zhData = getSiteDoc('data', 'zh-CN')
    expect(zhData.title).toBe('数据管理')
    expect(zhData.summaryMarkdown).toContain('.po-backup.zip')

    const zhImage2Image = getSiteDoc('image2image-workspace', 'zh-CN')
    expect(zhImage2Image.title).toBe('图生图工作区')
    expect(zhImage2Image.url).toBe(`${DOCS_BASE_URL}/image/image2image-workspace/`)

    const zhVideo = getSiteDoc('video-workspace', 'zh-CN')
    expect(zhVideo.title).toBe('视频工作区')
    expect(zhVideo.bodyMarkdown).toContain('/#/video/create')
    expect(zhVideo.url).toBe(`${DOCS_BASE_URL}/video/video-workspace/`)
  })
})
