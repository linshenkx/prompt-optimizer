import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const workspaceFiles = [
  '../packages/ui/src/components/basic-mode/BasicSystemWorkspace.vue',
  '../packages/ui/src/components/basic-mode/BasicUserWorkspace.vue',
  '../packages/ui/src/components/context-mode/ContextSystemWorkspace.vue',
  '../packages/ui/src/components/context-mode/ContextUserWorkspace.vue',
]

for (const relativePath of workspaceFiles) {
  const absolutePath = fileURLToPath(new URL(relativePath, import.meta.url))

  test(`${relativePath} keeps configuration access on every workspace selector`, async () => {
    const source = await readFile(absolutePath, 'utf8')
    const selectors = source.match(/<SelectWithConfig\b[\s\S]*?\/>/g) ?? []

    const textSelectors = source.match(/<TextModelSelector\b[\s\S]*?\/>/g) ?? []
    assert.ok(selectors.length, 'expected a prompt-template selector')
    assert.ok(textSelectors.length, 'expected a text-model selector')
    for (const selector of textSelectors) {
      assert.ok(selector.includes('@config='), 'text selector is missing its configuration handler')
    }

    for (const [index, selector] of selectors.entries()) {
      for (const binding of [':show-config-action="true"', ':show-empty-config-c-t-a="true"', '@config=']) {
        assert.ok(
          selector.includes(binding),
          `selector ${index + 1} is missing ${binding}`,
        )
      }
    }
  })
}
