import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount, shallowMount } from '@vue/test-utils'
import { defineComponent, h, ref } from 'vue'
import { NConfigProvider } from 'naive-ui'
import VariableManagerModal from '../../../src/components/variable/VariableManagerModal.vue'

const createVariableManager = (variables: Record<string, string> = {}) => {
  const addVariable = vi.fn()
  const manager = {
    resolveAllVariables: () => ({ ...variables }),
    getVariableSource: (name: string) => name === 'originalPrompt' ? 'predefined' : 'custom',
    isPredefinedVariable: (name: string) => name === 'originalPrompt'
  }

  return {
    addVariable,
    hook: {
      variableManager: ref(manager),
      addVariable: (name: string, value: string) => {
        variables[name] = value
        addVariable(name, value)
      }
    }
  }
}

describe('VariableManagerModal', () => {
  it('allows Chinese variable names in quick add', async () => {
    const { hook, addVariable } = createVariableManager()
    const wrapper = shallowMount(VariableManagerModal, {
      props: {
        visible: true,
        variableManager: hook as any
      }
    })

    ;(wrapper.vm as any).quickAddForm = {
      name: '中文变量',
      value: '测试值'
    }

    expect((wrapper.vm as any).canQuickAdd).toBe(true)

    await (wrapper.vm as any).quickAddVariable()

    expect(addVariable).toHaveBeenCalledWith('中文变量', '测试值')
    expect(wrapper.emitted('variableChange')?.[0]).toEqual(['中文变量', '测试值', 'add'])
  })

  it('blocks invalid and predefined names in quick add', () => {
    const { hook } = createVariableManager()
    const wrapper = shallowMount(VariableManagerModal, {
      props: {
        visible: true,
        variableManager: hook as any
      }
    })

    ;(wrapper.vm as any).quickAddForm = {
      name: 'foo bar',
      value: 'value'
    }
    expect((wrapper.vm as any).canQuickAdd).toBe(false)

    ;(wrapper.vm as any).quickAddForm = {
      name: 'originalPrompt',
      value: 'value'
    }
    expect((wrapper.vm as any).canQuickAdd).toBe(false)
  })

  describe('clicking a value in the table', () => {
    const Modal = defineComponent({ props: ['show'], template: '<div v-if="show"><slot/><slot name="footer"/></div>' })
    const clickValue = async (value: string, cellText: string) => {
      const { hook, addVariable } = createVariableManager({ brief: value })
      const wrapper = mount(NConfigProvider, {
        slots: { default: () => h(VariableManagerModal, { visible: true, variableManager: hook as any }) },
        global: { stubs: { NModal: Modal, AdaptiveModal: Modal } }
      })
      const cell = wrapper.findAll('span.cursor-pointer').find(span => span.text() === cellText)
      await cell!.trigger('click')
      await flushPromises()
      return { wrapper, addVariable }
    }

    it.each(['Tone: formal\nLength: short', 'Tone: formal\r\nLength: short', 'Tone: formal\n\n- short'])(
      'keeps the line breaks of %j when it is edited',
      async (value) => {
        const { wrapper, addVariable } = await clickValue(value, value)

        const field = wrapper.find<HTMLTextAreaElement>('textarea')
        expect(field.exists()).toBe(true)
        const shown = value.replace(/\r\n/g, '\n')
        expect(field.element.value).toBe(shown)

        await field.setValue(`${field.element.value}!`)
        await wrapper.findAll('.variable-editor-actions button')[1].trigger('click')
        await flushPromises()

        expect(addVariable.mock.calls).toEqual([['brief', `${shown}!`]])
        wrapper.unmount()
      }
    )

    it('still edits a single-line value in place', async () => {
      const { wrapper, addVariable } = await clickValue('formal', 'formal')

      expect(wrapper.find('textarea').exists()).toBe(false)
      const field = wrapper.findAll('input').find(input => input.element.value === 'formal')!
      await field.setValue('friendly')
      await field.trigger('keydown', { key: 'Enter' })

      expect(addVariable.mock.calls).toEqual([['brief', 'friendly']])
      wrapper.unmount()
    })
  })
})
