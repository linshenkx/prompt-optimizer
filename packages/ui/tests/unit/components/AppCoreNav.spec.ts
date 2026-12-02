import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import { mount } from '@vue/test-utils'

const routerPush = vi.hoisted(() => vi.fn())

vi.mock('../../../src/router', () => ({
  router: {
    currentRoute: {
      value: {
        path: '/favorites',
      },
    },
    push: routerPush,
  },
}))

import AppCoreNav from '../../../src/components/app-layout/AppCoreNav.vue'

const stubs = {
  FunctionModeSelector: defineComponent({
    name: 'FunctionModeSelector',
    props: ['modelValue', 'allowReselect'],
    emits: ['change'],
    setup(props, { emit }) {
      return () =>
        h('button', {
          'data-testid': 'function-mode',
          'data-value': props.modelValue,
          'data-allow-reselect': String(props.allowReselect),
          onClick: () => emit('change', props.modelValue),
        })
    },
  }),
  OptimizationModeSelectorUI: defineComponent({
    name: 'OptimizationModeSelectorUI',
    props: ['modelValue', 'functionMode', 'allowReselect'],
    emits: ['change'],
    setup(props, { emit }) {
      return () =>
        h('button', {
          'data-testid': 'optimization-mode',
          'data-value': props.modelValue,
          'data-function-mode': props.functionMode,
          'data-allow-reselect': String(props.allowReselect),
          onClick: () => emit('change', props.modelValue),
        })
    },
  }),
  ImageModeSelector: defineComponent({
    name: 'ImageModeSelector',
    props: ['modelValue', 'allowReselect'],
    emits: ['change'],
    setup(props, { emit }) {
      return () =>
        h('button', {
          'data-testid': 'image-mode',
          'data-value': props.modelValue,
          'data-allow-reselect': String(props.allowReselect),
          onClick: () => emit('change', props.modelValue),
        })
    },
  }),
}

describe('AppCoreNav', () => {
  beforeEach(() => {
    routerPush.mockClear()
  })

  it('uses the provided workspace path as active context on non-workspace routes', () => {
    const wrapper = mount(AppCoreNav, {
      props: {
        workspacePath: '/image/multiimage',
      },
      global: {
        stubs,
      },
    })

    expect(wrapper.find('[data-testid="function-mode"]').attributes('data-value')).toBe('image')
    expect(wrapper.find('[data-testid="image-mode"]').attributes('data-value')).toBe('multiimage')
    expect(wrapper.find('[data-testid="optimization-mode"]').exists()).toBe(false)
  })

  it('navigates back to the active workspace when the current image sub mode is reselected', async () => {
    const wrapper = mount(AppCoreNav, {
      props: {
        workspacePath: '/image/text2image',
        allowWorkspaceReselect: true,
      },
      global: {
        stubs,
      },
    })

    expect(wrapper.find('[data-testid="image-mode"]').attributes('data-allow-reselect')).toBe('true')

    await wrapper.find('[data-testid="image-mode"]').trigger('click')

    expect(routerPush).toHaveBeenCalledWith('/image/text2image')
  })

  it('can leave Favorites by selecting a different core workspace mode', async () => {
    const wrapper = mount(AppCoreNav, {
      props: {
        workspacePath: '/image/text2image',
        allowWorkspaceReselect: true,
      },
      global: {
        stubs,
      },
    })

    wrapper.findComponent({ name: 'FunctionModeSelector' }).vm.$emit('change', 'basic')

    expect(routerPush).toHaveBeenCalledWith('/basic/user')
  })

  it('can leave Favorites by selecting a different submode in the active workspace group', async () => {
    const wrapper = mount(AppCoreNav, {
      props: {
        workspacePath: '/basic/system',
        allowWorkspaceReselect: true,
      },
      global: {
        stubs,
      },
    })

    wrapper.findComponent({ name: 'OptimizationModeSelectorUI' }).vm.$emit('change', 'user')

    expect(routerPush).toHaveBeenCalledWith('/basic/user')
  })

  it('preserves secondary workspace selectors after cycling through modes without sub-selectors (video/arena)', async () => {
    const wrapper = mount(AppCoreNav, {
      props: {
        workspacePath: '/basic/user',
      },
      global: {
        stubs,
      },
    })

    expect(wrapper.find('[data-testid="optimization-mode"]').attributes('data-value')).toBe('user')
    expect(wrapper.find('[data-testid="workspace-mode-help-button"]').exists()).toBe(true)

    await wrapper.setProps({ workspacePath: '/video/create' })
    expect(wrapper.find('[data-testid="optimization-mode"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="image-mode"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="workspace-mode-help-button"]').exists()).toBe(true)

    await wrapper.setProps({ workspacePath: '/arena' })
    expect(wrapper.find('[data-testid="optimization-mode"]').exists()).toBe(false)

    await wrapper.setProps({ workspacePath: '/basic/user' })
    expect(wrapper.find('[data-testid="optimization-mode"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="optimization-mode"]').attributes('data-value')).toBe('user')

    await wrapper.setProps({ workspacePath: '/pro/multi' })
    expect(wrapper.find('[data-testid="optimization-mode"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="optimization-mode"]').attributes('data-value')).toBe('multi')

    await wrapper.setProps({ workspacePath: '/image/image2image' })
    expect(wrapper.find('[data-testid="image-mode"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="image-mode"]').attributes('data-value')).toBe('image2image')

    await wrapper.setProps({ workspacePath: '/basic/system' })
    expect(wrapper.find('[data-testid="optimization-mode"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="optimization-mode"]').attributes('data-value')).toBe('system')
  })
})
