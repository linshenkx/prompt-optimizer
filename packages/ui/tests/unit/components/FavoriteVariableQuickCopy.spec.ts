import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import FavoriteVariableQuickCopy from '../../../src/components/favorites/FavoriteVariableQuickCopy.vue'

const toastSuccess = vi.fn()
const toastError = vi.fn()

vi.mock('../../../src/composables/ui/useToast', () => ({
  useToast: () => ({
    success: toastSuccess,
    error: toastError,
  }),
}))

vi.mock('vue-i18n', async (importOriginal) => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

beforeEach(() => {
  vi.clearAllMocks()
})

describe('FavoriteVariableQuickCopy', () => {
  it('stays hidden when prompt has no variables', () => {
    const wrapper = mount(FavoriteVariableQuickCopy, {
      props: { content: 'Plain prompt without placeholders' },
    })
    expect(wrapper.find('[data-testid="favorite-variable-quick-copy"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('fills default and edited variable values and copies rendered prompt', async () => {
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })

    const incrementUseCount = vi.fn(async () => {})
    const wrapper = mount(FavoriteVariableQuickCopy, {
      props: {
        favoriteId: 'fav-1',
        content: 'Summarize {{topic}} in {{tone}} tone.',
        reproducibility: {
          variables: [
            { name: 'tone', defaultValue: 'crisp', description: '', required: false, options: [], source: 'manual' },
          ],
          examples: [],
          variableCount: 1,
          exampleCount: 0,
          hasInputImages: false,
        },
      },
      global: {
        provide: {
          services: { value: { favoriteManager: { incrementUseCount } } },
        },
      },
    })

    const topicInput = wrapper.get('[data-testid="favorite-variable-input-topic"] input')
    await topicInput.setValue('AI Agents')

    await wrapper.get('[data-testid="favorite-variable-copy-filled"]').trigger('click')
    await flushPromises()

    expect(writeText).toHaveBeenCalledWith('Summarize AI Agents in crisp tone.')
    expect(toastSuccess).toHaveBeenCalledWith('favorites.manager.preview.variableFill.copiedSuccess')
    expect(incrementUseCount).toHaveBeenCalledWith('fav-1')

    await wrapper.get('[data-testid="favorite-variable-reset"]').trigger('click')
    expect((topicInput.element as HTMLInputElement).value).toBe('')
    wrapper.unmount()
  })
})
