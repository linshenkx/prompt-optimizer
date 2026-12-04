import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import test from 'node:test'

const coreDirectory = new URL('../packages/core/', import.meta.url)

async function checkEntrypoints(format) {
  const { default: assert } = await import('node:assert/strict')
  const { readFileSync } = await import('node:fs')
  const { createRequire, registerHooks } = await import('node:module')
  const { name, exports: entrypoints } = JSON.parse(readFileSync('package.json', 'utf8'))
  const subpaths = Object.keys(entrypoints)
  assert.ok(subpaths.includes('.'), 'Core must export its root entrypoint')

  const require = createRequire(import.meta.url)
  const load = format === 'import' ? specifier => import(specifier) : require
  const resolve = format === 'import' ? import.meta.resolve : require.resolve
  const nativeImports = []
  const hooks = registerHooks({
    resolve(specifier, context, nextResolve) {
      // Track the bare form too, so stripping the mandatory node: prefix fails.
      if (specifier === 'node:sqlite' || specifier === 'sqlite') nativeImports.push(specifier)
      return nextResolve(specifier, context)
    },
  })

  try {
    for (const subpath of subpaths) {
      if (subpath === './node') continue
      const specifier = `${name}${subpath.slice(1)}`
      try {
        resolve(specifier)
      } catch (error) {
        // Skip optional subpaths unavailable in this format before executing module code.
        if (subpath !== '.' && error.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED') continue
        throw error
      }
      await load(specifier)
      assert.deepEqual(nativeImports, [], `Core ${subpath} pulled in SQLite`)
    }

    const nodeStorage = await load(`${name}/node`)
    assert.equal(typeof nodeStorage.SQLiteStorageProvider, 'function')
    assert.equal(typeof nodeStorage.openDesktopStorage, 'function')
    assert.ok(nativeImports.includes('node:sqlite'), 'Core ./node must use the native driver')
    assert.ok(!nativeImports.includes('sqlite'), 'Core ./node must preserve the node: prefix')
  } finally {
    hooks.deregister()
  }
}

for (const format of ['import', 'require']) {
  test(`Core ${format} entrypoints keep the native SQLite driver in the Node subpath`, () => {
    // Use Core's package scope for self-references and separate the module caches by format.
    const probe = spawnSync(process.execPath, [
      '--input-type=module', '--eval', `await (${checkEntrypoints})(process.argv[1])`, format,
    ], { cwd: coreDirectory, encoding: 'utf8' })
    if (probe.error) throw probe.error
    assert.equal(probe.status, 0, probe.stderr)
  })
}
