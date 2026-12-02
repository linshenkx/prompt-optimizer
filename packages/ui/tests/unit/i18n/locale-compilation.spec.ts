import { describe, expect, it } from 'vitest'
import { createI18n } from 'vue-i18n'
import zhCN from '../../../src/i18n/locales/zh-CN'
import zhTW from '../../../src/i18n/locales/zh-TW'
import enUS from '../../../src/i18n/locales/en-US'

function collectLeafKeys(node: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = []
  for (const [key, value] of Object.entries(node)) {
    const fullKey = prefix ? `${prefix}.${key}` : key
    if (typeof value === 'string') {
      keys.push(fullKey)
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      keys.push(...collectLeafKeys(value as Record<string, unknown>, fullKey))
    }
  }
  return keys
}

describe('i18n locale message compilation', () => {
  it.each([
    ['zh-CN', zhCN],
    ['zh-TW', zhTW],
    ['en-US', enUS],
  ] as const)('compiles every message in %s without vue-i18n syntax errors', (localeName, messages) => {
    const instance = createI18n({
      legacy: false,
      locale: localeName,
      messages: { [localeName]: messages },
      missingWarn: false,
      fallbackWarn: false,
      warnHtmlMessage: false,
    })

    const keys = collectLeafKeys(messages as unknown as Record<string, unknown>)
    expect(keys.length).toBeGreaterThan(100)

    const failures: string[] = []
    for (const key of keys) {
      try {
        instance.global.t(key)
      } catch (err) {
        failures.push(`${key}: ${(err as Error).message}`)
      }
    }

    expect(failures).toEqual([])
  })
})
