import test from 'node:test'
import assert from 'node:assert/strict'

import {
  DEFAULT_MAX_SOURCE_LINES,
  findFragileFenceRegexViolations,
  findLegacyStatsKeyViolations,
  findLineBudgetViolation,
  isLineBudgetEnforced,
  runArchitectureGuardrails,
} from './check-architecture-guardrails.mjs'

test('detects fragile non-greedy Markdown fence regexes while ignoring comments and anchored XML stripping', () => {
  const badCode = [
    '// example: /```json\\s*([\\s\\S]*?)\\s*```/i',
    'const match = content.match(/```json\\s*([\\s\\S]*?)\\s*```/i)',
    'const match2 = content.match(/```[a-zA-Z0-9_-]*\\s*([\\s\\S]*?)\\s*```/g)',
    'const match3 = content.match(/^```(?:json)?\\s*([\\s\\S]*?)\\s*```$/i)',
    'const match4 = content.match(/```json[\\s\\S]+?```/i)',
    "const match5 = new RegExp('```json\\\\s*([\\\\s\\\\S]*?)\\\\s*```', 'i')",
    "const match6 = RegExp('```json\\\\s*([\\\\s\\\\S]*?)\\\\s*```', 'i')",
    '/* inline */ const match7 = content.match(/```json([\\s\\S]*?)```/i)',
    'const commentIgnored = 1 // avoid /```json([\\s\\S]*?)```/',
    '/* full line block comment /```json([\\s\\S]*?)```/ */',
    'const ratio = a / b; const xmlOk = /^```(?:xml)?\\s*([\\s\\S]*?)```$/iu',
  ].join('\n')

  const violations = findFragileFenceRegexViolations(badCode, 'packages/core/src/services/foo.ts')
  assert.equal(violations.length, 7)
  assert.deepEqual(
    violations.map((v) => v.line),
    [2, 3, 4, 5, 6, 7, 8],
  )
})

test('blocks retired favorite_stats key outside the known legacy key allowlist', () => {
  const snippet = "await storage.setItem('favorite_stats', '{}')"
  assert.equal(
    findLegacyStatsKeyViolations(snippet, 'packages/core/src/services/favorite/manager.ts').length,
    1,
  )
  assert.equal(
    findLegacyStatsKeyViolations("/* ok */ await storage.setItem('favorite_stats', '{}')", 'packages/core/src/services/favorite/manager.ts').length,
    1,
  )
  assert.equal(
    findLegacyStatsKeyViolations("const x = 1 // legacy 'favorite_stats'", 'packages/core/src/services/favorite/manager.ts').length,
    0,
  )
  assert.equal(
    findLegacyStatsKeyViolations(snippet, 'packages/core/src/services/mcp-business/services.ts').length,
    0,
  )
})

test('enforces default line budget for new files and ratchet budgets for legacy files', () => {
  const overDefault = Array.from({ length: DEFAULT_MAX_SOURCE_LINES + 1 }, () => 'const x = 1').join('\n')
  const underDefaultWithTrailingNewline =
    Array.from({ length: DEFAULT_MAX_SOURCE_LINES }, () => 'const x = 1').join('\n') + '\n'

  assert.ok(findLineBudgetViolation(overDefault, 'packages/core/src/services/new-module.ts', {}))
  assert.equal(findLineBudgetViolation(underDefaultWithTrailingNewline, 'packages/core/src/services/new-module.ts', {}), null)
  assert.equal(
    findLineBudgetViolation(overDefault, 'packages/core/src/services/legacy.ts', {
      'packages/core/src/services/legacy.ts': DEFAULT_MAX_SOURCE_LINES + 5,
    }),
    null,
  )
  assert.equal(isLineBudgetEnforced('packages/ui/src/i18n/locales/en-US/common.ts'), false)
  assert.equal(isLineBudgetEnforced('packages/core/src/services/template/default-templates/foo.ts'), false)
})

test('current repository passes all architecture guardrails', () => {
  const violations = runArchitectureGuardrails(process.cwd())
  assert.deepEqual(violations, [])
})
