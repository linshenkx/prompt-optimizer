import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import VariableEditor from '../../../src/components/variable/VariableEditor.vue'
import { VARIABLE_VALIDATION } from '../../../src/types/variable'

const stubs = {
  NModal: {
    name: 'NModal',
    template: '<div><slot /><slot name="footer" /></div>',
    props: ['show', 'title', 'preset', 'style', 'maskClosable']
  },
  NForm: {
    name: 'NForm',
    template: '<form><slot /></form>',
    props: ['model', 'rules']
  },
  NFormItem: {
    name: 'NFormItem',
    template: '<div><slot /><slot name="feedback" /></div>',
    props: ['path', 'label', 'required']
  },
  NInput: {
    name: 'NInput',
    template: '<input :value="value" @input="$emit(\'update:value\', ($event.target as HTMLInputElement).value)" />',
    props: ['value', 'placeholder', 'disabled', 'clearable', 'type', 'autosize'],
    emits: ['update:value']
  },
  NButton: {
    name: 'NButton',
    template: '<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>',
    props: ['type', 'disabled', 'loading'],
    emits: ['click']
  },
  NSpace: {
    name: 'NSpace',
    template: '<div><slot /></div>',
    props: ['justify']
  },
  NText: {
    name: 'NText',
    template: '<span><slot /></span>',
    props: ['depth']
  }
}

const mountEditor = () => mount(VariableEditor, {
  props: {
    show: true,
    existingNames: []
  },
  global: {
    stubs
  }
})

describe('VariableEditor', () => {
  it('uses the shared variable-name contract so Chinese names are valid', () => {
    const wrapper = mountEditor()
    const nameRules = (wrapper.vm as any).formRules.name

    expect(nameRules[1].validator({}, '中文变量')).toBeUndefined()
    expect(nameRules[1].validator({}, 'foo bar')).toBeInstanceOf(Error)
    expect(nameRules[1].validator({}, '1name')).toBeInstanceOf(Error)
  })

  it('keeps predefined variable names blocked', () => {
    const wrapper = mountEditor()
    const nameRules = (wrapper.vm as any).formRules.name

    expect(nameRules[2].validator({}, 'originalPrompt')).toBeInstanceOf(Error)
  })

  it('displays saveError on desktop as well as compact layouts', () => {
    const wrapper = mount(VariableEditor, {
      props: {
        show: true,
        existingNames: [],
        saveError: 'Storage unavailable',
      },
      global: {
        stubs: {
          ...stubs,
          NAlert: { template: '<div class="alert-stub"><slot /></div>' },
        },
      },
    })

    expect(wrapper.text()).toContain('Storage unavailable')
  })

  describe('value length', () => {
    const max = VARIABLE_VALIDATION.MAX_VALUE_LENGTH
    const saveValue = async (value: string) => {
      const wrapper = mount(VariableEditor, {
        props: { show: true, existingNames: ['brief'], variable: { name: 'brief', value: 'short' } },
        global: { stubs: { AdaptiveModal: stubs.NModal, NModal: stubs.NModal } }
      })
      await wrapper.find('textarea').setValue(value)
      await wrapper.findAll('.variable-editor-actions button')[1].trigger('click')
      await flushPromises()
      const saved = wrapper.emitted('save')
      wrapper.unmount()
      return saved
    }

    it.each([5001, max])('saves a value of %i characters', async (length) => {
      const value = 'x'.repeat(length)
      expect(await saveValue(value)).toEqual([[{ name: 'brief', value }]])
    })

    it('does not save a value over the shared limit', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      expect(await saveValue('x'.repeat(max + 1))).toBeUndefined()
    })
  })
})
