import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { ref } from 'vue'
import { NTreeSelect } from 'naive-ui'
import type { FavoriteCategory } from '@prompt-optimizer/core'

import CategoryTreeSelect from '../../../src/components/CategoryTreeSelect.vue'

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string) => key,
    }),
  }
})

const stubs = {
  NModal: { template: '<div v-if="show"><slot /></div>', props: ['show'] },
  CategoryManager: { template: '<div />' },
}

describe('CategoryTreeSelect', () => {
  it('uses reactive categories prop as a single source of truth without duplicate fetches', async () => {
    const getCategories = vi.fn().mockResolvedValue([])
    const initialCategories: FavoriteCategory[] = []

    const wrapper = mount(CategoryTreeSelect, {
      props: {
        showAllOption: true,
        categories: initialCategories,
      },
      global: {
        provide: {
          services: ref({ favoriteManager: { getCategories } }),
        },
        stubs,
      },
    })
    await flushPromises()

    expect(getCategories).not.toHaveBeenCalled()
    expect(wrapper.findComponent(NTreeSelect).props('options')).toEqual([
      { label: 'favorites.manager.allCategories', key: '' },
    ])

    await wrapper.setProps({
      categories: [
        { id: 'cat-root', name: 'Root Cat', sortOrder: 0, createdAt: 1 },
        { id: 'cat-child', name: 'Child Cat', parentId: 'cat-root', sortOrder: 1, createdAt: 2 },
      ],
    })

    expect(wrapper.findComponent(NTreeSelect).props('options')).toEqual([
      { label: 'favorites.manager.allCategories', key: '' },
      {
        label: 'Root Cat',
        key: 'cat-root',
        children: [{ label: 'Child Cat', key: 'cat-child' }],
      },
    ])
  })

  it('reloads categories when dropdown opens in uncontrolled mode', async () => {
    const getCategories = vi
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ id: 'cat-new', name: 'Fresh Cat', sortOrder: 0, createdAt: 1 }])

    const wrapper = mount(CategoryTreeSelect, {
      global: {
        provide: {
          services: ref({ favoriteManager: { getCategories } }),
        },
        stubs,
      },
    })
    await flushPromises()

    expect(getCategories).toHaveBeenCalledTimes(1)
    expect(wrapper.findComponent(NTreeSelect).props('options')).toEqual([])

    wrapper.findComponent(NTreeSelect).vm.$emit('update:show', true)
    await flushPromises()

    expect(getCategories).toHaveBeenCalledTimes(2)
    expect(wrapper.findComponent(NTreeSelect).props('options')).toEqual([
      { label: 'Fresh Cat', key: 'cat-new' },
    ])
  })
})
