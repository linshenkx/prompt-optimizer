import { describe, expect, it } from 'vitest'

import { TemplateManager } from '../../../src/services/template/manager'
import { MemoryStorageProvider } from '../../../src/services/storage/memoryStorageProvider'
import { TemplateProcessor } from '../../../src/services/template/processor'
import type {
  BuiltinTemplateLanguage,
  ITemplateLanguageService,
} from '../../../src/services/template/languageService'

class StubTemplateLanguageService implements ITemplateLanguageService {
  private lang: BuiltinTemplateLanguage

  constructor(lang: BuiltinTemplateLanguage) {
    this.lang = lang
  }

  async initialize() {}
  async getCurrentLanguage() {
    return this.lang
  }
  async setLanguage(language: BuiltinTemplateLanguage) {
    this.lang = language
  }
  async toggleLanguage() {
    this.lang = this.lang === 'zh-CN' ? 'en-US' : 'zh-CN'
    return this.lang
  }
  async isValidLanguage(language: string) {
    return language === 'zh-CN' || language === 'en-US'
  }
  async getSupportedLanguages() {
    return ['zh-CN', 'en-US'] as BuiltinTemplateLanguage[]
  }
  getLanguageDisplayName(language: BuiltinTemplateLanguage) {
    return language
  }
  isInitialized() {
    return true
  }
}

describe('general-optimize guardrails', () => {
  it('preserves constraints, avoids assuming unspecified stacks, and discourages verbatim repetition (zh & en)', async () => {
    const cases: Array<{
      lang: BuiltinTemplateLanguage
      expectedSubstrings: string[]
    }> = [
      {
        lang: 'zh-CN',
        expectedSubstrings: ['{{variable_name}}', '限制条件', '不要替用户强行假定唯一方案', '逐字重复'],
      },
      {
        lang: 'en-US',
        expectedSubstrings: [
          '{{variable_name}}',
          'explicit constraints',
          'do not assume a single arbitrary approach',
          'repeating the same constraint verbatim',
        ],
      },
    ]

    for (const { lang, expectedSubstrings } of cases) {
      const manager = new TemplateManager(
        new MemoryStorageProvider(),
        new StubTemplateLanguageService(lang)
      )
      const template = await manager.getTemplate('general-optimize')
      const messages = TemplateProcessor.processTemplate(template, {
        originalPrompt: 'Test prompt',
      })

      const systemContent = messages.find((m) => m.role === 'system')?.content ?? ''
      const userContent = messages.find((m) => m.role === 'user')?.content ?? ''

      expect(userContent).toBe('Test prompt')
      for (const expected of expectedSubstrings) {
        expect(systemContent).toContain(expected)
      }
      expect(systemContent).not.toContain('{{=<% %>=}}')
      expect(systemContent).not.toContain('<%={{ }}=%>')

      const tokens = systemContent.match(/\{\{[^{}]+\}\}/g) ?? []
      expect(tokens).toEqual(['{{variable_name}}'])
    }
  })
})
