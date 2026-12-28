import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, shallowMount } from '@vue/test-utils'
import { ref } from 'vue'
import { setActivePinia } from 'pinia'
import { PromptService } from '@prompt-optimizer/core'

import ContextSystemWorkspace from '../../src/components/context-mode/ContextSystemWorkspace.vue'
import ContextUserWorkspace from '../../src/components/context-mode/ContextUserWorkspace.vue'
import { resetFunctionModelManagerSingleton } from '../../src/composables/model/useFunctionModelManager'
import { useProMultiMessageSession } from '../../src/stores/session/useProMultiMessageSession'
import { useProVariableSession } from '../../src/stores/session/useProVariableSession'
import { useSessionManager } from '../../src/stores/session/useSessionManager'
import { createPreferenceServiceStub, createTestPinia } from '../utils/pinia-test-helpers'

vi.mock('vue-i18n', async (importOriginal) => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key, locale: ref('en-US') }),
}))

vi.mock('../../src/composables/ui/useToast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() }),
}))

type Mode = 'pro-variable' | 'pro-multi'

// Runs a test in the mounted workspace and returns the messages that reach the model.
const runTest = async (
  mode: Mode,
  messages: Array<{ role: string; content: string }>,
  temporaryVariables: Record<string, string>,
) => {
  const session = {
    prompt: messages[0]!.content,
    temporaryVariables,
    conversationMessagesSnapshot: messages.map((message, index) => ({ id: `message-${index}`, ...message })),
    selectedMessageId: 'message-0',
    testVariants: [{ id: 'a', version: 0, modelKey: 'test-model' }],
  }
  const modelManager = {
    ensureInitialized: vi.fn(),
    getAllModels: vi.fn().mockResolvedValue([]),
    getEnabledModels: vi.fn().mockResolvedValue([]),
    getModel: vi.fn().mockResolvedValue({}),
  }
  const sendMessageStream = vi.fn()
  const { pinia, services } = createTestPinia({
    preferenceService: createPreferenceServiceStub({
      get: async (key: string, fallback: unknown) => (key === `session/v1/${mode}` ? session : fallback) as any,
    }),
    modelManager: modelManager as any,
    promptService: new PromptService(modelManager as any, { sendMessageStream } as any, {} as any, {} as any),
  })
  setActivePinia(pinia)
  useSessionManager().injectSubModeReaders({
    getFunctionMode: () => 'pro',
    getBasicSubMode: () => 'user',
    getProSubMode: () => (mode === 'pro-multi' ? 'multi' : 'variable'),
    getImageSubMode: () => 'text2image',
  })
  await (mode === 'pro-multi' ? useProMultiMessageSession : useProVariableSession)(pinia).restoreSession()
  const component = mode === 'pro-multi' ? ContextSystemWorkspace : ContextUserWorkspace
  const wrapper = shallowMount(component as typeof ContextUserWorkspace, {
    props: { isCompareMode: true, globalVariables: {}, predefinedVariables: {} },
    global: { plugins: [pinia], provide: { services: ref(services) } },
  })
  await flushPromises()

  await (wrapper.vm as any).runVariant('a')

  return sendMessageStream.mock.calls[0]?.[0]
}

describe('context workspace variables', () => {
  afterEach(() => resetFunctionModelManagerSingleton())

  it.each<Mode>(['pro-variable', 'pro-multi'])('%s sends a value that names another variable as written', async (mode) => {
    const sent = await runTest(
      mode,
      [{ role: 'user', content: 'Improve: {{prompt}}' }],
      { prompt: 'Hi {{who}}', who: 'Bob' },
    )

    expect(sent).toEqual([{ role: 'user', content: 'Improve: Hi {{who}}' }])
  })

  it('fills in the variables of the messages quoted by conversationContext', async () => {
    const sent = await runTest(
      'pro-multi',
      [
        { role: 'system', content: 'Context: {{conversationContext}}' },
        { role: 'user', content: 'Write about {{topic}}' },
      ],
      { topic: 'cats and {{who}}', who: 'Bob' },
    )

    expect(sent).toEqual([
      { role: 'system', content: 'Context: SYSTEM: Context: \n\nUSER: Write about cats and {{who}}' },
      { role: 'user', content: 'Write about cats and {{who}}' },
    ])
  })
})
