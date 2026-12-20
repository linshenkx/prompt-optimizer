import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { groups } = require('./e2e-groups.js')

const readJson = (relativePath) =>
  JSON.parse(fs.readFileSync(path.join(process.cwd(), relativePath), 'utf8'))

test('root lint includes isolated UI consumer checks plus existing package lint/typechecks', () => {
  const rootPackage = readJson('package.json')

  assert.equal(typeof rootPackage.scripts?.lint, 'string')
  assert.match(rootPackage.scripts.lint, /\blint:core\b/)
  assert.match(rootPackage.scripts.lint, /\blint:ui\b/)
  assert.match(rootPackage.scripts.lint, /\btypecheck:ui\b/)
  assert.match(rootPackage.scripts.lint, /\blint:mcp-server\b/)
  assert.match(rootPackage.scripts.lint, /\btypecheck:core\b/)
  assert.match(rootPackage.scripts.lint, /\btypecheck:core:tests\b/)
  assert.match(rootPackage.scripts.lint, /\btypecheck:mcp-server\b/)
  assert.match(rootPackage.scripts.lint, /\bbuild:ui-types\b/)
  assert.match(rootPackage.scripts.lint, /\btypecheck:web\b/)
  assert.match(rootPackage.scripts.lint, /\btypecheck:extension\b/)
  assert.equal(typeof rootPackage.scripts?.['lint:core'], 'string')
  assert.equal(typeof rootPackage.scripts?.['lint:ui'], 'string')
  assert.equal(typeof rootPackage.scripts?.['typecheck:ui'], 'string')
  assert.equal(typeof rootPackage.scripts?.['lint:mcp-server'], 'string')
  assert.equal(typeof rootPackage.scripts?.['typecheck:core'], 'string')
  assert.equal(typeof rootPackage.scripts?.['typecheck:core:tests'], 'string')
  assert.equal(typeof rootPackage.scripts?.['typecheck:mcp-server'], 'string')
  assert.equal(typeof rootPackage.scripts?.['build:ui-types'], 'string')
  assert.equal(typeof rootPackage.scripts?.['typecheck:web'], 'string')
  assert.equal(typeof rootPackage.scripts?.['typecheck:extension'], 'string')
})

test('repo gate includes Docker PWA and docs build-context regressions', () => {
  const { scripts } = readJson('package.json')
  const repoCommand = scripts['test:repo'].split(/\s+/)
  for (const spec of [
    'scripts/check-architecture-guardrails.test.mjs',
    'scripts/docker-pwa.test.mjs',
    'scripts/docker-docs-context.test.mjs',
  ]) {
    assert.ok(repoCommand.includes(spec), `Missing repo gate regression: ${spec}`)
  }
  assert.match(scripts['test:repo'], /\bpnpm check:architecture\b/)
})

test('daily gate includes Web/PWA unit tests alongside existing repo, core and UI checks', () => {
  const { scripts } = readJson('package.json')
  const gateTasks = scripts['test:gate'].split(/\s+/)

  for (const task of ['test:repo', 'test:gate:core', 'test:gate:ui', 'test:gate:web']) {
    assert.ok(gateTasks.includes(task), `Daily gate must run ${task}`)
  }
  // Web shell tests mock the UI exports, but Vite still resolves their package
  // entry. Build prerequisites must work even without existing dist artifacts.
  assert.equal(scripts['test:gate:web'], 'pnpm -F @prompt-optimizer/core build && pnpm -F @prompt-optimizer/ui build:bundle && pnpm -F @prompt-optimizer/web test:unit')
  assert.equal(readJson('packages/web/package.json').scripts['test:unit'], 'vitest run tests/unit')
})

test('core gate includes deterministic storage, IPC, saved model and compare regressions', () => {
  assert.equal(readJson('package.json').scripts['test:gate:core'], 'pnpm -F @prompt-optimizer/core test:gate')
  const gateSpecs = readJson('packages/core/package.json').scripts['test:gate'].split(/\s+/)
  for (const spec of [
    'tests/unit/utils/vcr.spec.ts',
    'tests/unit/utils/llm-mock-service.spec.ts',
    'tests/unit/utils/json-response.test.ts',
    'tests/unit/utils/structured-llm.test.ts',
    'tests/unit/storage/atomic-writes.test.ts',
    'tests/unit/variable-value-generation/variable-response.test.ts',
    'tests/unit/preference/read-snapshot.test.ts',
    'tests/unit/preference/compare-and-set.test.ts',
    'tests/unit/preference/indexeddb-compare-and-set.test.ts',
    'tests/unit/data/workspace-session-transfer.test.ts',
    'tests/unit/utils/ipc-serialization.test.ts',
    'tests/unit/services/electron-proxy-ipc-serialization.test.ts',
    'tests/unit/favorite/electron-proxy.test.ts',
    'tests/services/favorite/manager-extended.test.ts',
    'tests/services/favorite/backup-restore.test.ts',
    'tests/unit/model/parameter-definition-compatibility.test.ts',
    'tests/unit/model/manager.parameter-compatibility.test.ts',
    'tests/unit/evaluation/result-compare-evidence-behavior.test.ts',
    'tests/unit/evaluation/structured-compare-prompts.test.ts',
    'tests/unit/evaluation/rewrite-from-evaluation.test.ts',
  ]) {
    assert.ok(gateSpecs.includes(spec), `Missing core gate regression: ${spec}`)
    assert.ok(fs.existsSync(path.join('packages/core', spec)), `Core gate spec does not exist: ${spec}`)
  }
})

test('local and CI storage gates check the built Core entrypoint boundary', () => {
  const { scripts } = readJson('package.json')
  const workflow = fs.readFileSync('.github/workflows/test.yml', 'utf8')
  const entrypointTest = 'scripts/check-core-entrypoints.test.mjs'
  assert.ok(scripts['test:storage'].split(/\s+/).includes(entrypointTest))
  assert.ok(workflow.split(/\s+/).includes(entrypointTest))
})

test('daily browser gate includes model-free workspace regressions without dropping existing suites', () => {
  const { scripts } = readJson('package.json')
  const browserTasks = scripts['test:gate:e2e'].split(/\s+/)

  for (const task of ['test:e2e:workspace-regression', 'test:e2e:gate:replay', 'test:e2e:extension']) {
    assert.ok(browserTasks.includes(task), `Daily browser gate must run ${task}`)
  }
  const regressionCommand = scripts['test:e2e:workspace-regression']
  assert.match(regressionCommand, /\bE2E_EMPTY_MODEL_CONFIG=1\b/)
  assert.match(regressionCommand, /\bE2E_VCR_MODE=live\b/)
  assert.ok(regressionCommand.split(/\s+/).includes('workspaceRegression'))

  for (const spec of [
    'tests/e2e/regression/model-configuration-smoke.spec.ts',
    'tests/e2e/session-persistence/workspace-source-preview.spec.ts',
    'tests/e2e/session-persistence/workspace-split-bindings.spec.ts',
    'tests/e2e/session-persistence/cross-window-conflict.spec.ts',
  ]) {
    assert.ok(groups.workspaceRegression.includes(spec), `Missing daily regression: ${spec}`)
  }
  for (const spec of groups.workspaceRegression) {
    assert.ok(fs.existsSync(spec), `Workspace regression does not exist: ${spec}`)
  }

  const workflow = fs.readFileSync('.github/workflows/test.yml', 'utf8')
  assert.match(workflow, /run:\s*pnpm test:gate\s*$/m)
  assert.match(workflow, /run:\s*pnpm test:gate:e2e\s*$/m)
})

test('core package exposes a dedicated typecheck script', () => {
  const corePackage = readJson(path.join('packages', 'core', 'package.json'))

  assert.equal(typeof corePackage.scripts?.typecheck, 'string')
  assert.match(corePackage.scripts.typecheck, /\btsc\b/)
  assert.match(corePackage.scripts.typecheck, /--noEmit/)
})

test('web and extension package typecheck scripts use isolated tsconfig files', () => {
  const webPackage = readJson(path.join('packages', 'web', 'package.json'))
  const extensionPackage = readJson(path.join('packages', 'extension', 'package.json'))
  const webTypecheckConfig = readJson(path.join('packages', 'web', 'tsconfig.typecheck.json'))
  const extensionTypecheckConfig = readJson(path.join('packages', 'extension', 'tsconfig.typecheck.json'))

  assert.equal(typeof webPackage.scripts?.typecheck, 'string')
  assert.match(webPackage.scripts.typecheck, /tsconfig\.typecheck\.json/)
  assert.equal(typeof extensionPackage.scripts?.typecheck, 'string')
  assert.match(extensionPackage.scripts.typecheck, /tsconfig\.typecheck\.json/)

  assert.equal(webTypecheckConfig.compilerOptions?.paths?.['@prompt-optimizer/ui'], undefined)
  assert.equal(webTypecheckConfig.compilerOptions?.paths?.['@prompt-optimizer/ui/*'], undefined)
  assert.equal(extensionTypecheckConfig.compilerOptions?.paths?.['@prompt-optimizer/ui'], undefined)
  assert.equal(extensionTypecheckConfig.compilerOptions?.paths?.['@prompt-optimizer/ui/*'], undefined)
  assert.match(extensionTypecheckConfig.include.join(' '), /\benv\.d\.ts\b/)
})

test('web dev loads root env while extension build stays isolated from root env', () => {
  const webViteConfig = fs.readFileSync(path.join(process.cwd(), 'packages', 'web', 'vite.config.ts'), 'utf8')
  const extensionViteConfig = fs.readFileSync(path.join(process.cwd(), 'packages', 'extension', 'vite.config.ts'), 'utf8')

  assert.match(webViteConfig, /loadEnv\(mode,\s*monorepoRoot\)/)
  assert.match(webViteConfig, /envDir:\s*monorepoRoot/)
  assert.match(webViteConfig, /DEFAULT_VITE_ENV/)
  assert.match(webViteConfig, /'process\.env'/)

  assert.doesNotMatch(extensionViteConfig, /loadEnv\(mode,\s*monorepoRoot\)/)
  assert.doesNotMatch(extensionViteConfig, /envDir:\s*monorepoRoot/)
  assert.doesNotMatch(extensionViteConfig, /DEFAULT_VITE_ENV/)
  assert.doesNotMatch(extensionViteConfig, /'process\.env'/)
})

test('npx can resolve the single product MCP command before the workspace build', () => {
  const mcpPackagePath = path.join('packages', 'mcp-server', 'package.json')
  const mcpPackage = readJson(mcpPackagePath)
  assert.deepEqual(Object.keys(mcpPackage.bin), ['prompt-optimizer-product-mcp'])
  const binEntry = mcpPackage.bin['prompt-optimizer-product-mcp']

  const binTargetPath = path.join(path.dirname(mcpPackagePath), binEntry)
  assert.equal(
    fs.existsSync(binTargetPath),
    true,
    `Expected ${binTargetPath} to exist so pnpm can create the workspace bin shim during install`,
  )
})

test('desktop package includes every runtime window icon', () => {
  const desktopPackage = readJson(path.join('packages', 'desktop', 'package.json'))
  const packagedFiles = desktopPackage.build?.files ?? []

  assert.ok(
    packagedFiles.includes('icons/**/*'),
    'Desktop build.files must include the icons directory used by main.js at runtime',
  )

  for (const iconName of ['app-icon.ico', 'app-icon.icns', 'app-icon.png']) {
    const iconPath = path.join(process.cwd(), 'packages', 'desktop', 'icons', iconName)
    assert.equal(fs.existsSync(iconPath), true, `Expected runtime icon ${iconPath} to exist`)
  }
})

test('desktop package defines a path-safe executable name', () => {
  const desktopPackage = readJson(path.join('packages', 'desktop', 'package.json'))
  const executableName = desktopPackage.build?.executableName

  assert.match(
    executableName,
    /^[A-Za-z0-9._() -]+$/,
    'Desktop executableName must remain safe for Linux AppImage file paths',
  )
})
