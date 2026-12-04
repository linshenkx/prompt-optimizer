import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { promisify } from 'node:util'

const exec = promisify(execFile)
const repository = path.resolve(import.meta.dirname, '..')
const source = 'packages/ui/src/docs/site-docs.ts'
const control = 'package.json'
const locales = ['en', 'zh']
const excluded = [
  '.env',
  '.env.local',
  '.env.production',
  '.git/config',
  '.codex-run/local-run/output.json',
  '.codex-tmp/scratch.txt',
  'node_modules/dependency.js',
  'packages/ui/node_modules/dependency.js',
  'docs/architecture/example.md',
  'mkdocs/mkdocs.yml',
  'mkdocs/docs/assets/images/diagram.png',
  ...locales.flatMap(locale => [
    `mkdocs/docs/${locale}/assets/images/diagram.png`,
    `mkdocs/docs/${locale}/assets/excluded.md`,
  ]),
]

async function writeFixture(context, relative, content) {
  const target = path.join(context, relative)
  await fs.mkdir(path.dirname(target), { recursive: true })
  await fs.writeFile(target, content)
}

function findLocaleImports(sourceText, locale) {
  const relativeImports = [...sourceText.matchAll(/^\s*import\s+[\w$]+\s+from\s+['"]([^'"\r\n]+\.md)\?raw['"]/gm)]
  const root = `mkdocs/docs/${locale}/`
  return [...new Set(relativeImports
    .map(([, specifier]) => path.posix.normalize(path.posix.join(path.posix.dirname(source), specifier)))
    .filter(relative => relative.startsWith(root)))]
}

async function verifyIncluded(output, expected) {
  for (const [relative, contents] of expected) {
    const exported = await fs.readFile(path.join(output, relative))
    assert.deepEqual(exported, contents, `${relative} must reach the build unchanged`)
  }
}

test('Docker build context includes in-app help without shipping docs assets or local files', { timeout: 120_000 }, async t => {
  try {
    await exec('docker', ['version', '--format', '{{.Server.Version}}'], { timeout: 10_000 })
  } catch (error) {
    if (process.env.CI || process.env.DOCKER_CONTEXT_TEST_REQUIRED === '1') throw error
    t.skip('Docker daemon unavailable. The build-context regression runs in CI.')
    return
  }

  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'prompt-optimizer-docker-context-'))
  t.after(() => fs.rm(temp, { recursive: true, force: true }))
  const context = path.join(temp, 'context')
  const output = path.join(temp, 'output')
  const sourceContents = await fs.readFile(path.join(repository, source))
  const controlContents = await fs.readFile(path.join(repository, control))
  const fixtures = new Map([[source, sourceContents], [control, controlContents]])
  for (const [relative, contents] of fixtures) await writeFixture(context, relative, contents)
  for (const relative of ['.dockerignore', 'Dockerfile.dockerignore']) {
    try {
      await fs.copyFile(path.join(repository, relative), path.join(context, relative))
    } catch (error) {
      if (error.code !== 'ENOENT' || relative === '.dockerignore') throw error
    }
  }
  for (const relative of excluded) await writeFixture(context, relative, 'excluded fixture\n')

  const localeInputs = new Map()
  for (const locale of locales) {
    const imports = findLocaleImports(sourceContents.toString('utf8'), locale)
    assert.ok(imports.length, `Find actual raw Markdown imports for ${locale}`)
    const expected = new Map()
    for (const relative of imports) {
      const contents = await fs.readFile(path.join(repository, relative))
      expected.set(relative, contents)
      await writeFixture(context, relative, contents)
    }
    const nested = `mkdocs/docs/${locale}/__context_probe__/nested/example.md`
    const nestedContents = Buffer.from('nested Markdown fixture\n')
    expected.set(nested, nestedContents)
    await writeFixture(context, nested, nestedContents)
    localeInputs.set(locale, expected)
  }

  // Reproduce the production Dockerfile's COPY without pulling a base image.
  await writeFixture(context, 'Dockerfile', 'FROM scratch\nCOPY . /\n')
  await exec('docker', [
    'buildx', 'build', '--progress', 'plain', '--provenance=false', '--sbom=false',
    '--output', `type=local,dest=${output}`, context,
  ], { timeout: 90_000 })

  for (const [locale, expected] of localeInputs) {
    await t.test(`${locale} help includes every Markdown import and a nested page`, async () => {
      await verifyIncluded(output, expected)
    })
  }
  await t.test('excluded paths are missing and ordinary source reaches the build', async () => {
    await verifyIncluded(output, fixtures)
    for (const relative of excluded) {
      await assert.rejects(fs.stat(path.join(output, relative)), { code: 'ENOENT' }, `${relative} must be excluded`)
    }
  })
})
