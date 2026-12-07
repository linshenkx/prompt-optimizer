import { mount } from '@vue/test-utils'
import { ChangeType } from '@prompt-optimizer/core'
import { describe, expect, it } from 'vitest'
import TextDiff from '../../../src/components/TextDiff.vue'

describe('TextDiff', () => {
  it('shows signed totals alongside the changed text and hides an empty summary', async () => {
    const wrapper = mount(TextDiff, {
      props: {
        originalText: 'A B', optimizedText: 'A C',
        compareResult: {
          summary: { additions: 1, deletions: 1, unchanged: 1 },
          fragments: [
            { index: 0, type: ChangeType.UNCHANGED, text: 'A ' },
            { index: 1, type: ChangeType.REMOVED, text: 'B' },
            { index: 2, type: ChangeType.ADDED, text: 'C' },
          ],
        },
      },
    })
    try {
      expect(wrapper.get('.text-diff__summary .diff-added').text()).toBe('+1')
      expect(wrapper.get('.text-diff__summary .diff-removed').text()).toBe('-1')
      expect(wrapper.get('.diff-text .diff-added').text()).toBe('C')
      expect(wrapper.get('.diff-text .diff-removed').text()).toBe('B')
      await wrapper.setProps({ compareResult: { fragments: [], summary: { additions: 0, deletions: 0, unchanged: 0 } } })
      expect(wrapper.find('.text-diff__summary').exists()).toBe(false)
    } finally { wrapper.unmount() }
  })
})
