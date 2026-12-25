import { describe, expect, it, vi } from 'vitest'
import { VARIABLE_VALIDATION, type IPreferenceService } from '@prompt-optimizer/core'
import { SmartVariableExtractor } from '../../../src/services/SmartVariableExtractor'
import { PromptDataConverter } from '../../../src/services/PromptDataConverter'
import { EnhancedTemplateProcessor } from '../../../src/services/EnhancedTemplateProcessor'
import { VariableManager } from '../../../src/services/VariableManager'

const createMockPreferenceService = (): IPreferenceService => ({
  get: vi.fn(async (_key, defaultValue) => defaultValue),
  set: vi.fn(async () => {}),
  delete: vi.fn(async () => {}),
  keys: vi.fn(async () => []),
  clear: vi.fn(async () => {}),
  getAll: vi.fn(async () => ({})),
  exportData: vi.fn(async () => ({})),
  importData: vi.fn(async () => {}),
  getDataType: vi.fn(async () => 'preferences'),
  validateData: vi.fn(async () => true),
})

describe('Variable validation and replacement safety', () => {
  it('allows Unicode and underscore variable names in SmartVariableExtractor and filters invalid placeholders', () => {
    const extractor = new SmartVariableExtractor()

    const chinese = extractor.extractVariable('Hello world', 'world', '目标对象', 6, 11)
    expect(chinese.updatedContent).toBe('Hello {{目标对象}}')

    const leadingUnderscore = extractor.extractVariable('Hello world', 'world', '_target', 6, 11)
    expect(leadingUnderscore.updatedContent).toBe('Hello {{_target}}')

    expect(() => extractor.extractVariable('Hello world', 'world', '1invalid', 6, 11)).toThrow()
    expect(() => extractor.extractVariable('Hello world', 'world', '__proto__', 6, 11)).toThrow()

    const scanned = extractor.scanVariables('{{#section}}{{valid_name}}{{中文}}{{bad name}}{{/section}}')
    expect(scanned.map((item) => item.name)).toEqual(['valid_name', '中文'])
  })

  it('preserves $ replacement patterns and regex metacharacters during variable replacement', () => {
    const extractor = new SmartVariableExtractor()
    const converter = new PromptDataConverter()
    const processor = new EnhancedTemplateProcessor()

    const valueWithDollars = 'Cost is $100 ($& / $$ / $1)'

    expect(
      extractor.replaceVariables('Price: {{price}}', { price: valueWithDollars }),
    ).toBe(`Price: ${valueWithDollars}`)

    const openaiResult = converter.toOpenAI(
      {
        messages: [{ role: 'user', content: 'Value: {{user.name+1}} / {{price}}' }],
      },
      {
        'user.name+1': 'Alice',
        price: valueWithDollars,
      },
    )
    expect(openaiResult.success).toBe(true)
    expect(openaiResult.data?.messages[0].content).toBe(`Value: Alice / ${valueWithDollars}`)

    expect(
      processor.replaceVariables('Price: {{price}}', { price: valueWithDollars }),
    ).toBe(`Price: ${valueWithDollars}`)

    expect(
      processor.previewReplacement('Price: {{price}}', { price: valueWithDollars }, true).processed,
    ).toBe(`Price: [${valueWithDollars}]`)
  })

  it('enforces predefined-name and max-length rules in VariableManager.importVariables', async () => {
    const manager = new VariableManager(createMockPreferenceService())
    await manager.waitForInitialization()

    manager.importVariables(JSON.stringify({
      customVariables: {
        valid_var: 'ok',
        '中文变量': '值',
        originalPrompt: 'should not override predefined',
        too_long: 'x'.repeat(VARIABLE_VALIDATION.MAX_VALUE_LENGTH + 1),
        '__proto__': 'polluted',
      },
    }))

    expect(manager.listVariables()).toEqual({
      valid_var: 'ok',
      '中文变量': '值',
    })
  })
})
