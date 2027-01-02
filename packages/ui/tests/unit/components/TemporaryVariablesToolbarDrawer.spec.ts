import { describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, provide, ref } from 'vue'
import { mount } from '@vue/test-utils'
import { NDialogProvider } from 'naive-ui'
import TemporaryVariablesPanel from '../../../src/components/variable/TemporaryVariablesPanel.vue'
import { TEST_VARIABLES_TOOLBAR_TARGET_KEY } from '../../../src/composables/variable/testVariablesToolbarContext'
import type { TestVariableManager } from '../../../src/composables/variable/useTestVariableManager'

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({ t: (key: string, params?: Record<string, unknown>) => params ? `${key}:${JSON.stringify(params)}` : key }),
  }
})

function createMockManager(vars: Record<string, string>): TestVariableManager {
  const record = ref({ ...vars })
  return {
    showAddVariableDialog: ref(false),
    newVariableName: ref(''),
    newVariableValue: ref(''),
    newVariableNameError: ref(''),
    sortedVariables: ref(Object.keys(vars)),
    mergedVariables: record,
    getVariableSource: () => 'test',
    getVariableDisplayValue: (name: string) => record.value[name] ?? '',
    getVariablePlaceholder: () => 'placeholder',
    validateNewVariableName: vi.fn(),
    handleVariableValueChange: (name: string, val: string) => { record.value[name] = val },
    renameVariable: vi.fn(() => true),
    handleAddVariable: vi.fn(() => true),
    handleDeleteVariable: vi.fn(),
    handleClearAllVariables: vi.fn(),
    handleSaveToGlobal: vi.fn(),
  } as unknown as TestVariableManager
}

describe('TemporaryVariablesPanel toolbar-docked popover and pin drawer', () => {
  it('renders 0 inline bars when toolbar target is provided, teleports compact trigger, and pins with capped scroll height', async () => {
    const toolbarEl = document.createElement('div')
    document.body.appendChild(toolbarEl)
    const targetRef = ref<HTMLElement | null>(toolbarEl)

    const manager = createMockManager({
      subject: 'ceramic mug with matte glaze',
      lighting: 'soft morning window light',
    })

    const Host = defineComponent({
      setup() {
        provide(TEST_VARIABLES_TOOLBAR_TARGET_KEY, targetRef)
        return () => h(NDialogProvider, null, {
          default: () => h(TemporaryVariablesPanel, { manager }),
        })
      },
    })

    const wrapper = mount(Host, {
      attachTo: document.body,
      global: { stubs: { teleport: false } },
    })
    await nextTick()

    // Unpinned: nothing rendered inline above the test toolbar
    expect(wrapper.find('.empty-variables-bar').exists()).toBe(false)
    expect(wrapper.find('[data-testid="temporary-variables-pinned-card"]').exists()).toBe(false)

    // Compact trigger is teleported into toolbarEl
    const trigger = toolbarEl.querySelector('[data-testid="test-variables-trigger"]') as HTMLButtonElement | null
    expect(trigger).not.toBeNull()
    expect(trigger?.textContent).toContain('test.variables.countBadge:{"count":2}')

    // Click trigger to open popover, then click Pin
    trigger?.click()
    await nextTick()
    const pinBtn = document.querySelector('[data-testid="test-variables-pin"]') as HTMLButtonElement | null
    expect(pinBtn).not.toBeNull()
    pinBtn?.click()
    await nextTick()

    // Pinned inline card now exists with capped max-height list
    const pinnedCard = wrapper.find('[data-testid="temporary-variables-pinned-card"]')
    expect(pinnedCard.exists()).toBe(true)
    const listEl = pinnedCard.find('.temporary-variable-list--scrollable')
    expect(listEl.exists()).toBe(true)
    expect(listEl.attributes('style')).toContain('max-height: 196px')

    // Click Unpin to collapse back to 0 inline height
    await pinnedCard.get('[data-testid="test-variables-unpin"]').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-testid="temporary-variables-pinned-card"]').exists()).toBe(false)

    wrapper.unmount()
    toolbarEl.remove()
  })
})
