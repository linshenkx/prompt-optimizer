import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

import { toComparableFileUrl } from './direct-execution.mjs'

export const DEFAULT_MAX_SOURCE_LINES = 800

const SOURCE_FILE_RE = /^packages\/(core|ui|web|extension|mcp-server)\/src\/.*\.(ts|tsx|vue)$/
const EXCLUDED_SIZE_SEGMENTS = [
  '/i18n/locales/',
  '/default-templates/',
  '/docs/',
  '/examples/',
  '/__generated__/',
]

// 存量超过 800 行的文件棘轮预算：只降不升，防止继续膨胀；拆分降至 800 行以内后应从表中移除。
export const LEGACY_LINE_BUDGETS = Object.freeze({
  'packages/core/src/services/evaluation/service.ts': 3460,
  'packages/ui/src/components/image-mode/ImageText2ImageWorkspace.vue': 2760,
  'packages/ui/src/components/app-layout/PromptOptimizerApp.vue': 2390,
  'packages/ui/src/components/image-mode/ImageImage2ImageWorkspace.vue': 2370,
  'packages/ui/src/components/context-mode/ContextUserWorkspace.vue': 2290,
  'packages/ui/src/components/context-mode/ContextSystemWorkspace.vue': 2250,
  'packages/ui/src/components/image-mode/ImageMultiImageWorkspace.vue': 2010,
  'packages/ui/src/components/data-manager/useDataManager.ts': 1870,
  'packages/ui/src/components/basic-mode/BasicSystemWorkspace.vue': 1830,
  'packages/ui/src/utils/remote-backup.ts': 1790,
  'packages/core/src/services/llm/adapters/openai-adapter.ts': 1710,
  'packages/ui/src/components/basic-mode/BasicUserWorkspace.vue': 1700,
  'packages/ui/src/components/TemplateManager.vue': 1690,
  'packages/ui/src/components/FavoriteEditorForm.vue': 1610,
  'packages/ui/src/components/evaluation/EvaluationPanel.vue': 1570,
  'packages/ui/src/utils/favorite-share-export.ts': 1500,
  'packages/ui/src/composables/app/useAppPromptGardenImport.ts': 1460,
  'packages/core/src/services/favorite/manager.ts': 1450,
  'packages/core/src/services/model/manager.ts': 1440,
  'packages/ui/src/config/naive-theme.ts': 1410,
  'packages/ui/src/components/FavoriteReproducibilityEditor.vue': 1390,
  'packages/ui/src/components/FavoriteLibraryWorkspace.vue': 1380,
  'packages/ui/src/composables/model/useTextModelManager.ts': 1260,
  'packages/core/src/services/prompt/service.ts': 1250,
  'packages/ui/src/components/common/PromptGardenInspirationPopover.vue': 1200,
  'packages/ui/src/components/OutputDisplayCore.vue': 1180,
  'packages/ui/src/components/context-mode/ContextEditor.vue': 1180,
  'packages/ui/src/components/variable-extraction/VariableAwareInput.vue': 1170,
  'packages/ui/src/components/variable/VariableManagerModal.vue': 1150,
  'packages/ui/src/components/PromptPanel.vue': 1140,
  'packages/ui/src/components/FavoriteDetailPanel.vue': 1110,
  'packages/ui/src/components/video-mode/VideoReverseAction.vue': 1080,
  'packages/ui/src/composables/system/useUpdater.ts': 1080,
  'packages/core/src/services/llm/adapters/gemini-adapter.ts': 1030,
  'packages/ui/src/components/TextModelEditModal.vue': 1020,
  'packages/ui/src/composables/prompt/useConversationOptimization.ts': 970,
  'packages/ui/src/stores/session/useImageImage2ImageSession.ts': 950,
  'packages/ui/src/components/ImageModelEditModal.vue': 910,
  'packages/core/src/services/llm/adapters/anthropic-adapter.ts': 900,
  'packages/ui/src/components/evaluation/CompareRoleConfigDialog.vue': 900,
  'packages/ui/src/composables/app/useAppFavorite.ts': 880,
  'packages/ui/src/components/common/QuickModelSetupCard.vue': 870,
  'packages/ui/src/stores/session/useImageText2ImageSession.ts': 860,
  'packages/ui/src/utils/remote-snapshot-backup.ts': 850,
  'packages/ui/src/stores/session/useBasicSystemSession.ts': 840,
  'packages/ui/src/stores/session/useImageMultiImageSession.ts': 840,
  'packages/ui/src/components/variable-extraction/codemirror-extensions.ts': 820,
})

// 禁止手写非贪婪 Markdown 围栏正则（易被 JSON 字符串值内部的 ``` 截断）：
// - 任意含 json 标记的非贪婪围栏正则（含 *? / +?、字面量与 new RegExp）一律禁止；
// - 任意未首尾锚定（缺少 ^...$）的非贪婪通用围栏正则一律禁止。
const NON_GREEDY_FENCE_LITERAL_RE = /\/((?:\\\/|[^/\n])*```(?:\\\/|[^/\n])*[+*]\?(?:\\\/|[^/\n])*```(?:\\\/|[^/\n])*)\/[a-z]*/gi
const NON_GREEDY_FENCE_CTOR_RE = /(?:\bnew\s+)?\bRegExp\(\s*(['"`])((?:\\.|(?!\1)[^\n])*```(?:\\.|(?!\1)[^\n])*[+*]\?(?:\\.|(?!\1)[^\n])*```(?:\\.|(?!\1)[^\n])*)\1/gi

function stripInlineCommentsFromLine(line) {
  let quote = null
  let inRegex = false
  let result = ''
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    const next = line[i + 1]
    if (quote) {
      result += ch
      if (ch === '\\' && i + 1 < line.length) {
        result += next
        i += 1
        continue
      }
      if (ch === quote) quote = null
      continue
    }
    if (inRegex) {
      result += ch
      if (ch === '\\' && i + 1 < line.length) {
        result += next
        i += 1
        continue
      }
      if (ch === '/') inRegex = false
      continue
    }
    if (ch === '\'' || ch === '"' || ch === '`') {
      quote = ch
      result += ch
      continue
    }
    if (ch === '/' && next === '/') {
      break
    }
    if (ch === '/' && next === '*') {
      const end = line.indexOf('*/', i + 2)
      if (end === -1) break
      result += ' '
      i = end + 1
      continue
    }
    if (ch === '/') {
      // 简单区分正则字面量起点（位于语句开头或操作符后）
      const prevNonSpace = result.trimEnd().slice(-1)
      if (!prevNonSpace || '(=[,:!&|?{};'.includes(prevNonSpace)) {
        inRegex = true
      }
    }
    result += ch
  }
  return result
}

function isFragileFencePattern(body) {
  if (/json/i.test(body)) return true
  const isFullStringAnchored = body.startsWith('^') && body.endsWith('$')
  return !isFullStringAnchored
}

function isFragileFenceRegexLine(line) {
  const code = stripInlineCommentsFromLine(line)
  for (const match of code.matchAll(NON_GREEDY_FENCE_LITERAL_RE)) {
    if (isFragileFencePattern(match[1])) return true
  }
  for (const match of code.matchAll(NON_GREEDY_FENCE_CTOR_RE)) {
    if (isFragileFencePattern(match[2])) return true
  }
  return false
}

const ALLOWED_LEGACY_STATS_KEY_FILES = new Set([
  'packages/core/src/services/mcp-business/services.ts',
])

export function isTrackedSourcePath(filePath) {
  const normalized = filePath.replace(/\\/g, '/')
  return SOURCE_FILE_RE.test(normalized)
}

export function isLineBudgetEnforced(filePath) {
  const normalized = filePath.replace(/\\/g, '/')
  if (!isTrackedSourcePath(normalized)) return false
  return !EXCLUDED_SIZE_SEGMENTS.some((segment) => normalized.includes(segment))
}

function isCommentOnlyLine(line) {
  const trimmed = line.trim()
  if (
    trimmed.length === 0 ||
    trimmed.startsWith('//') ||
    trimmed.startsWith('*') ||
    trimmed.startsWith('*/')
  ) {
    return true
  }
  return stripInlineCommentsFromLine(line).trim().length === 0
}

export function findFragileFenceRegexViolations(contents, filePath) {
  const normalized = filePath.replace(/\\/g, '/')
  const violations = []
  const lines = contents.split(/\r?\n/)

  lines.forEach((line, index) => {
    if (isCommentOnlyLine(line)) return
    if (isFragileFenceRegexLine(line)) {
      violations.push({
        rule: 'no-fragile-fence-regex',
        file: normalized,
        line: index + 1,
        message: 'Use extractJsonFence/extractCodeFences/parseModelJsonObject from @prompt-optimizer/core instead of a non-greedy backtick fence regex.',
      })
    }
  })

  return violations
}

export function findLegacyStatsKeyViolations(contents, filePath) {
  const normalized = filePath.replace(/\\/g, '/')
  if (ALLOWED_LEGACY_STATS_KEY_FILES.has(normalized)) return []

  const violations = []
  const lines = contents.split(/\r?\n/)
  lines.forEach((line, index) => {
    if (isCommentOnlyLine(line)) return
    const code = stripInlineCommentsFromLine(line)
    if (/['"`]favorite_stats['"`]/.test(code)) {
      violations.push({
        rule: 'no-favorite-stats-key',
        file: normalized,
        line: index + 1,
        message: 'favorite_stats storage cache is retired; compute stats dynamically via FavoriteManager.getStats().',
      })
    }
  })
  return violations
}

export function countSourceLines(contents) {
  if (contents.length === 0) return 0
  return contents.replace(/\r?\n$/, '').split(/\r?\n/).length
}

export function findLineBudgetViolation(contents, filePath, budgets = LEGACY_LINE_BUDGETS) {
  const normalized = filePath.replace(/\\/g, '/')
  if (!isLineBudgetEnforced(normalized)) return null

  const lineCount = countSourceLines(contents)
  const maxLines = budgets[normalized] ?? DEFAULT_MAX_SOURCE_LINES
  if (lineCount > maxLines) {
    return {
      rule: 'max-source-lines',
      file: normalized,
      line: lineCount,
      message: `File has ${lineCount} lines, exceeding the ${maxLines}-line budget. Split cohesive responsibilities into a dedicated module instead of growing this file.`,
    }
  }
  return null
}

function getCandidateSourceFiles(cwd) {
  const output = execFileSync(
    'git',
    ['-c', 'core.quotepath=false', 'ls-files', '--cached', '--others', '--exclude-standard'],
    {
      cwd,
      encoding: 'utf8',
    }
  )

  return Array.from(
    new Set(
      output
        .split(/\r?\n/)
        .map((entry) => entry.trim().replace(/\\/g, '/'))
        .filter((entry) => entry && isTrackedSourcePath(entry))
    )
  )
}

export function runArchitectureGuardrails(cwd = process.cwd()) {
  const violations = []
  const files = getCandidateSourceFiles(cwd)

  for (const filePath of files) {
    const absPath = path.join(cwd, filePath)
    if (!fs.existsSync(absPath)) continue
    const contents = fs.readFileSync(absPath, 'utf8')

    violations.push(...findFragileFenceRegexViolations(contents, filePath))
    violations.push(...findLegacyStatsKeyViolations(contents, filePath))
    const budgetViolation = findLineBudgetViolation(contents, filePath)
    if (budgetViolation) violations.push(budgetViolation)
  }

  for (const budgetedFile of Object.keys(LEGACY_LINE_BUDGETS)) {
    const absPath = path.join(cwd, budgetedFile)
    if (!fs.existsSync(absPath)) {
      violations.push({
        rule: 'stale-line-budget',
        file: budgetedFile,
        line: 1,
        message: 'File in LEGACY_LINE_BUDGETS no longer exists; remove the stale budget entry.',
      })
      continue
    }
    const lineCount = countSourceLines(fs.readFileSync(absPath, 'utf8'))
    if (lineCount <= DEFAULT_MAX_SOURCE_LINES) {
      violations.push({
        rule: 'stale-line-budget',
        file: budgetedFile,
        line: lineCount,
        message: `File is now ${lineCount} lines (<= ${DEFAULT_MAX_SOURCE_LINES}); remove it from LEGACY_LINE_BUDGETS to lock in the improvement.`,
      })
    }
  }

  return violations
}

export function isDirectExecution(importMetaUrl, argv1) {
  if (!argv1) return false
  return importMetaUrl === toComparableFileUrl(argv1)
}

function main() {
  const violations = runArchitectureGuardrails(process.cwd())
  if (violations.length === 0) {
    console.log('[architecture-guardrails] All architecture guardrails passed')
    return
  }

  console.error('[architecture-guardrails] Architecture guardrail violations detected:')
  for (const v of violations) {
    console.error(`  - [${v.rule}] ${v.file}:${v.line} ${v.message}`)
  }
  process.exitCode = 1
}

if (isDirectExecution(import.meta.url, process.argv[1])) {
  main()
}
