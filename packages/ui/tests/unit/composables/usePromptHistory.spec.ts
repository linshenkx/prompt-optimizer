import { flushPromises } from '@vue/test-utils'
import {
  createHistoryManager,
  HISTORY_ERROR_CODES,
  MemoryStorageProvider,
  type IModelManager,
  type PromptRecord,
} from '@prompt-optimizer/core'
import { effectScope, ref, shallowRef } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { usePromptHistory } from '../../../src/composables/prompt/usePromptHistory'
import type { AppServices } from '../../../src/types/services'

const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }))
vi.mock('../../../src/composables/ui/useToast', () => ({ useToast: () => toast }))
vi.mock('vue-i18n', () => ({ useI18n: () => ({ t: (key: string) => key }) }))

async function setup() {
  const storage = new MemoryStorageProvider()
  const historyManager: AppServices['historyManager'] = createHistoryManager(storage, {} as IModelManager)
  const seed = {
    originalPrompt: 'start', optimizedPrompt: 'result', type: 'optimize' as const,
    timestamp: 1, modelKey: 'model', modelName: 'Fixture', templateId: 'template',
  }
  const { chainId } = await historyManager.createNewChain({ ...seed, id: 'root' })
  await historyManager.addRecord({
    ...seed, chainId, id: 'next', type: 'iterate', version: 2, previousId: 'root',
  })
  await historyManager.createNewChain({ ...seed, id: 'other' })

  const prompt = ref('start')
  const optimized = ref('result')
  const current = ref(chainId)
  const versions = ref<PromptRecord[]>((await historyManager.getChain(chainId)).versions)
  const selected = ref('next')
  const scope = effectScope()
  const history = scope.run(() => usePromptHistory(
    shallowRef({ historyManager } as AppServices), prompt, optimized, current, versions, selected,
  ))!
  await flushPromises()
  return { history, historyManager, storage, chainId, prompt, optimized, current, versions, selected, scope }
}

describe('usePromptHistory.handleDeleteChain', () => {
  it('removes every version in one storage update and clears the selected chain', async ({ onTestFinished }) => {
    const ctx = await setup()
    onTestFinished(() => ctx.scope.stop())
    const save = ctx.storage.setItem.bind(ctx.storage)
    const write = vi.spyOn(ctx.storage, 'setItem')
      .mockImplementationOnce(save)
      .mockRejectedValueOnce(new Error('interrupted after the first write'))

    await ctx.history.handleDeleteChain(ctx.chainId)
    await flushPromises()

    expect((await ctx.historyManager.getRecords()).map(r => r.id)).toEqual(['other'])
    expect(write).toHaveBeenCalledTimes(1)
    expect(ctx.history.history.map(c => c.rootRecord.id)).toEqual(['other'])
    expect([ctx.prompt.value, ctx.optimized.value, ctx.current.value, ctx.selected.value]).toEqual(['', '', '', ''])
    expect(ctx.versions.value).toEqual([])
  })

  it('keeps the chain and selection when storage rejects the deletion', async ({ onTestFinished }) => {
    const ctx = await setup()
    onTestFinished(() => ctx.scope.stop())
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    onTestFinished(() => { log.mockRestore() })
    vi.spyOn(ctx.storage, 'updateData').mockRejectedValueOnce(new Error('write failed'))

    await ctx.history.handleDeleteChain(ctx.chainId)

    const chain = await ctx.historyManager.getChain(ctx.chainId)
    expect(chain.versions.map(r => r.id)).toEqual(['root', 'next'])
    expect(ctx.current.value).toBe(ctx.chainId)
    expect(ctx.selected.value).toBe('next')
    expect(toast.error).toHaveBeenCalledWith('toast.error.historyChainDeleteFailed')
  })

  it('ignores missing chains without error toast and avoids redundant getAllChains reads', async ({ onTestFinished }) => {
    const ctx = await setup()
    onTestFinished(() => ctx.scope.stop())
    toast.error.mockClear()
    const listSpy = vi.spyOn(ctx.historyManager, 'getAllChains')

    await ctx.history.handleDeleteChain('missing-chain')
    await flushPromises()
    expect(toast.error).not.toHaveBeenCalled()
    expect(listSpy).not.toHaveBeenCalled()

    await ctx.history.handleDeleteChain(ctx.chainId)
    await flushPromises()
    expect(listSpy).toHaveBeenCalledTimes(1)
  })

  it('clears stale UI drawer item and selection when IPC reports RecordNotFoundError', async ({ onTestFinished }) => {
    const ctx = await setup()
    onTestFinished(() => ctx.scope.stop())
    toast.error.mockClear()
    const listSpy = vi.spyOn(ctx.historyManager, 'getAllChains')
    // Simulate another tab deleting the chain first while current UI still renders it.
    vi.spyOn(ctx.historyManager, 'deleteChain').mockRejectedValueOnce({
      code: HISTORY_ERROR_CODES.RECORD_NOT_FOUND,
      message: `[${HISTORY_ERROR_CODES.RECORD_NOT_FOUND}] Chain already deleted`,
    })

    await ctx.history.handleDeleteChain(ctx.chainId)
    await flushPromises()

    expect(toast.error).not.toHaveBeenCalled()
    expect(listSpy).not.toHaveBeenCalled()
    expect(ctx.history.history.map(c => c.chainId)).not.toContain(ctx.chainId)
    expect([ctx.prompt.value, ctx.optimized.value, ctx.current.value, ctx.selected.value]).toEqual(['', '', '', ''])
    expect(ctx.versions.value).toEqual([])
  })

  it('does not swallow concurrent currentChainId updates triggered in the same tick', async ({ onTestFinished }) => {
    const ctx = await setup()
    onTestFinished(() => ctx.scope.stop())
    const listSpy = vi.spyOn(ctx.historyManager, 'getAllChains')

    // Start clearing selection via deleteChain, then immediately mutate selection to a new chain
    // before Vue flushes watchers.
    await ctx.history.handleDeleteChain(ctx.chainId)
    expect(listSpy).toHaveBeenCalledTimes(1)

    const concurrent = await ctx.historyManager.createNewChain({
      originalPrompt: 'concurrent',
      optimizedPrompt: 'concurrent-res',
      type: 'optimize',
      timestamp: 2,
      modelKey: 'model',
      modelName: 'Fixture',
      templateId: 'template',
      id: 'concurrent-root',
    })
    ctx.current.value = concurrent.chainId
    await flushPromises()

    expect(listSpy).toHaveBeenCalledTimes(2)
    expect(ctx.history.history.map(c => c.chainId)).toContain(concurrent.chainId)
  })
})
