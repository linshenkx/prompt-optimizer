import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const uiSrcDir = path.resolve(__dirname, '../../../src')

function collectVueFiles(dir: string): string[] {
  const results: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      results.push(...collectVueFiles(fullPath))
    } else if (entry.name.endsWith('.vue')) {
      results.push(fullPath)
    }
  }
  return results
}

function escapeRegExp(value: string): string {
  return value.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')
}

describe('scoped Naive UI selector guards', () => {
  it('never targets NScrollbar classes with bare scoped selectors (Naive UI NScrollbar drops parent data-v-* attributes)', () => {
    const violations: string[] = []

    for (const file of collectVueFiles(uiSrcDir)) {
      const source = fs.readFileSync(file, 'utf8')
      if (!source.includes('<NScrollbar') || !/<style\b[^>]*scoped/.test(source)) {
        continue
      }

      const scrollbarClasses = Array.from(
        source.matchAll(/<NScrollbar\b[^>]*\bclass="([^"]+)"/g),
      )
        .flatMap((match) => match[1].split(/\s+/))
        .filter((cls) => cls && !cls.startsWith('ui-'))

      if (!scrollbarClasses.length) continue

      const scopedCss = Array.from(
        source.matchAll(/<style\b[^>]*scoped[^>]*>([\s\S]*?)<\/style>/g),
      )
        .map((match) => match[1])
        .join('\n')
        .replace(/\/\*[\s\S]*?\*\//g, '')

      const ruleMatches = Array.from(scopedCss.matchAll(/([^{};]+)\{/g))
      for (const cls of scrollbarClasses) {
        const clsRe = new RegExp(`\\.${escapeRegExp(cls)}(?![\\w-])`)
        for (const ruleMatch of ruleMatches) {
          const selectorGroup = ruleMatch[1].trim()
          if (selectorGroup.startsWith('@')) continue
          for (const rawSelector of selectorGroup.split(',')) {
            const selector = rawSelector.trim()
            const idx = selector.search(clsRe)
            if (idx === -1) continue
            const before = selector.slice(0, idx)
            if (!before.includes(':deep(') && !before.includes(':global(')) {
              const rel = path.relative(uiSrcDir, file).replace(/\\/g, '/')
              violations.push(`${rel}: "${selector}" targets <NScrollbar class="... ${cls} ..."> without parent :deep()`)
            }
          }
        }
      }
    }

    expect(violations).toEqual([])
  })
})
