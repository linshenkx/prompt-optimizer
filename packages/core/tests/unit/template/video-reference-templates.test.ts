import { describe, expect, it } from 'vitest'
import { ALL_TEMPLATES } from '../../../src/services/template/default-templates'
import { StaticLoader } from '../../../src/services/template/static-loader'
import { TemplateProcessor } from '../../../src/services/template/processor'
import { templateSchema } from '../../../src/services/template/types'
import { readVideoSession } from '../../../src/services/video/session'

describe('video reference templates and recipe session compatibility', () => {
  it('registers video-prompt-migration and validates templateType schema', () => {
    const loader = new StaticLoader()
    const templates = loader.loadTemplates()
    const ids = Object.values(ALL_TEMPLATES).map((tpl) => tpl.id)

    expect(ids).toContain('video-prompt-from-reference')
    expect(ids).toContain('video-prompt-migration')
    expect(templates.all['video-prompt-migration']).toBeDefined()
    expect(templates.byType['video-prompt-migration'].zh['video-prompt-migration']).toBeDefined()
    expect(templates.byType['video-prompt-migration'].en['video-prompt-migration']).toBeDefined()
    expect(
      templateSchema.safeParse(templates.byType['video-prompt-migration'].zh['video-prompt-migration']).success,
    ).toBe(true)
  })

  it('renders replicate and migrate video templates cleanly with or without variable extraction', () => {
    const loader = new StaticLoader()
    const templates = loader.loadTemplates()
    const replicateZh = templates.byType['video-prompt-composition'].zh['video-prompt-from-reference']
    const replicateEn = templates.byType['video-prompt-composition'].en['video-prompt-from-reference']
    const migrateZh = templates.byType['video-prompt-migration'].zh['video-prompt-migration']
    const migrateEn = templates.byType['video-prompt-migration'].en['video-prompt-migration']

    const [repZhNoVars] = TemplateProcessor.processTemplate(replicateZh, {})
    expect(repZhNoVars.content).toContain('"defaults":{}')
    expect(repZhNoVars.content).not.toContain('{{#extractVariables}}')
    expect(repZhNoVars.content).not.toContain('{{主体}}')

    const [repZhWithVars] = TemplateProcessor.processTemplate(replicateZh, { extractVariables: 'true' })
    expect(repZhWithVars.content).not.toContain('{{#extractVariables}}')
    expect(repZhWithVars.content).not.toContain('{{=<%')
    expect(repZhWithVars.content).toContain('{{主体}}')
    expect(repZhWithVars.content).toContain('{{产品}}')
    expect(repZhWithVars.content).toContain('{{场景}}')

    const [repEnWithVars] = TemplateProcessor.processTemplate(replicateEn, { extractVariables: 'true' })
    expect(repEnWithVars.content).not.toContain('{{#extractVariables}}')
    expect(repEnWithVars.content).toContain('{{subject}}')
    expect(repEnWithVars.content).toContain('{{product}}')

    const [migZh] = TemplateProcessor.processTemplate(migrateZh, {
      originalPrompt: '磨砂玻璃香水瓶',
      extractVariables: 'true',
    })
    expect(migZh.content).not.toContain('{{{originalPrompt}}}')
    expect(migZh.content).not.toContain('{{#extractVariables}}')
    expect(migZh.content).toContain('磨砂玻璃香水瓶')
    expect(migZh.content).toContain('{{主体}}')

    const [migEn] = TemplateProcessor.processTemplate(migrateEn, {
      originalPrompt: 'frosted glass perfume bottle',
      extractVariables: 'true',
    })
    expect(migEn.content).not.toContain('{{{originalPrompt}}}')
    expect(migEn.content).not.toContain('{{#extractVariables}}')
    expect(migEn.content).toContain('frosted glass perfume bottle')
    expect(migEn.content).toContain('{{subject}}')
  })

  it('keeps legacy video sessions compatible and preserves optional recipe variables cleanly', () => {
    const legacy = readVideoSession({
      originalPrompt: 'A sailboat glides across calm water.',
      optimizedPrompt: 'Wide shot of a red sailboat at dawn.',
      columns: {
        a: { source: 'original', configId: 'cfg-1', params: { duration: 5, ratio: '16:9' } },
        b: { source: 'workspace', configId: 'cfg-1', params: { duration: 5 } },
        c: { source: 'workspace', configId: 'cfg-1' },
        d: { source: 'workspace', configId: 'cfg-1' },
      },
    })
    expect(legacy.temporaryVariables).toEqual({})
    expect(legacy.columns.a.variableOverrides).toBeUndefined()
    expect(legacy.columns.a.params).toEqual({ duration: 5, ratio: '16:9' })

    const modern = readVideoSession({
      originalPrompt: 'Slow orbit around {{product}} on a wet slate table.',
      optimizedPrompt: 'Slow orbit around {{product}} on a wet slate table.',
      temporaryVariables: { product: 'ceramic vase' },
      columns: {
        a: { source: 'original', configId: 'cfg-1', params: { duration: 5 }, variableOverrides: { product: 'glass bottle' } },
        b: { source: 'workspace', configId: 'cfg-1', variableOverrides: {} },
        c: { source: 'workspace', configId: 'cfg-1' },
        d: { source: 'workspace', configId: 'cfg-1' },
      },
    })
    expect(modern.temporaryVariables).toEqual({ product: 'ceramic vase' })
    expect(modern.columns.a.variableOverrides).toEqual({ product: 'glass bottle' })
    expect(modern.columns.b.variableOverrides).toBeUndefined()
    expect(modern.columns.a.params).toEqual({ duration: 5 })
  })
})
