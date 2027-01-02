import 'fake-indexeddb/auto'
import { mount } from '@vue/test-utils'
import { defineComponent, shallowRef } from 'vue'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  DexieStorageProvider,
  MemoryStorageProvider,
  createPreferenceService,
  type IPreferenceService,
  type IStorageProvider,
} from '@prompt-optimizer/core'
import { useVariableManager, type VariableManagerHooks } from '../../../src/composables/prompt/useVariableManager'
import { createVariableManager } from '../../../src/services/VariableManager'
import type { AppServices } from '../../../src/types/services'
import type { VariableStorage } from '../../../src/types/variable'

const STORAGE_KEY = 'variableManager.storage'
const read = (preferences: IPreferenceService) =>
  preferences.get<VariableStorage | null>(STORAGE_KEY, null)

// Dexie has an atomic compare-and-set; the memory provider, like the Electron proxy, does not.
describe.each<[string, () => IStorageProvider]>([
  ['IndexedDB', () => new DexieStorageProvider()],
  ['a store without compareAndSet', () => new MemoryStorageProvider()],
])('variables shared by several managers on %s', (_name, createStorage) => {
  let storage: IStorageProvider
  let preferences: IPreferenceService

  beforeEach(async () => {
    storage = createStorage()
    await storage.clearAll()
    preferences = createPreferenceService(storage)
  })

  afterEach(async () => {
    if (storage instanceof DexieStorageProvider) await storage.close()
  })

  it('keeps a variable saved by another component of the same page', async () => {
    const services = shallowRef({ preferenceService: preferences } as AppServices)
    // PromptOptimizerApp and OutputDisplayCore each call the composable.
    const mountOwner = () => {
      let hook!: VariableManagerHooks
      const wrapper = mount(defineComponent({
        setup() {
          hook = useVariableManager(services)
          return () => null
        },
      }))
      return { hook, wrapper }
    }
    const owners = [mountOwner(), mountOwner()]
    const [app, output] = owners.map(owner => owner.hook)
    await expect.poll(() => app.isReady.value && output.isReady.value).toBe(true)

    app.addVariable('brand', 'Acme')
    await expect.poll(async () => (await read(preferences))?.customVariables).toEqual({ brand: 'Acme' })
    output.addVariable('tone', 'friendly')

    await expect.poll(async () => (await read(preferences))?.customVariables)
      .toEqual({ brand: 'Acme', tone: 'friendly' })
    owners.forEach(owner => owner.wrapper.unmount())
  })

  it('applies edits and deletions made at the same time by two managers', async () => {
    await preferences.set(STORAGE_KEY, { customVariables: { old: '1', kept: '2' }, advancedModeEnabled: false })
    const first = await createVariableManager(preferences)
    const second = await createVariableManager(preferences)

    first.setVariable('brand', 'Acme')
    second.deleteVariable('old')
    first.importVariables(JSON.stringify({ customVariables: { city: 'Paris' } }))
    second.setVariable('kept', '3')

    await expect.poll(async () => (await read(preferences))?.customVariables)
      .toEqual({ kept: '3', brand: 'Acme', city: 'Paris' })
    expect((await createVariableManager(preferences)).listVariables())
      .toEqual({ kept: '3', brand: 'Acme', city: 'Paris' })
  })

  it('does not restore old variables when only the mode or the messages change', async () => {
    const stale = await createVariableManager(preferences)
    const current = await createVariableManager(preferences)
    current.setVariable('brand', 'Acme')
    await expect.poll(async () => (await read(preferences))?.customVariables).toEqual({ brand: 'Acme' })

    stale.setAdvancedModeEnabled(true)
    stale.setLastConversationMessages([{ role: 'user', content: 'Hi {{brand}}' }])

    await expect.poll(() => read(preferences)).toEqual({
      customVariables: { brand: 'Acme' },
      advancedModeEnabled: true,
      lastConversationMessages: [{ role: 'user', content: 'Hi {{brand}}' }],
    })
  })
})

it('keeps variables saved in two browser tabs at the same time', async () => {
  // Separate providers and preference services share only the database.
  const storages = [new DexieStorageProvider(), new DexieStorageProvider()]
  await storages[0].clearAll()
  const [firstTab, secondTab] = await Promise.all(
    storages.map(storage => createVariableManager(createPreferenceService(storage))),
  )

  const expected: Record<string, string> = {}
  for (let index = 0; index < 10; index++) {
    firstTab.setVariable(`first_${index}`, `${index}`)
    secondTab.setVariable(`second_${index}`, `${index}`)
    expected[`first_${index}`] = expected[`second_${index}`] = `${index}`
  }

  await expect.poll(async () => (await read(createPreferenceService(storages[0])))?.customVariables)
    .toEqual(expected)
  await Promise.all(storages.map(storage => storage.close()))
})
