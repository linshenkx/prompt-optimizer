import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { mount } from '@vue/test-utils'
import MediaHandoffMenu from '../../../src/components/media/MediaHandoffMenu.vue'

const sendToMock = vi.fn(async () => true)
const isVideoDisabledMock = vi.fn(() => false)

vi.mock('../../../src/composables/media/useMediaHandoff', () => ({
  useMediaHandoff: () => ({
    handingOff: ref(false),
    sendTo: sendToMock,
    isVideoDisabled: isVideoDisabledMock,
  }),
}))

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({ t: (key: string) => key }),
  }
})

const stubs = {
  // Naive registers components by their unprefixed names (for example Dropdown).
  Dropdown: {
    name: 'NDropdown',
    props: ['options', 'disabled'],
    emits: ['select'],
    template: '<div><slot /></div>',
  },
  Button: { template: '<button><slot name="icon" /><slot /></button>' },
  Icon: { template: '<span><slot /></span>' },
}

describe('MediaHandoffMenu', () => {
  afterEach(() => {
    vi.clearAllMocks()
    isVideoDisabledMock.mockReturnValue(false)
  })

  it('exposes all cross-workspace targets and forwards selected action with source', () => {
    const source = { assetId: 'img_123', name: 'shot.png' }
    const wrapper = mount(MediaHandoffMenu, {
      props: { source, testId: 'handoff-btn' },
      global: { stubs },
    })
    const dropdown = wrapper.findComponent({ name: 'NDropdown' })
    const options = dropdown.props('options') as Array<{ key: string; children?: Array<{ key: string }> }>
    expect(options.map((o) => o.key)).toEqual(['i2i', 'multiimage', 'video-group', 'arena'])
    expect(options[2].children?.map((c) => c.key)).toEqual([
      'video-first',
      'video-last',
      'video-reference',
    ])

    dropdown.vm.$emit('select', 'video-first')
    expect(sendToMock).toHaveBeenCalledWith('video-first', source)
  })

  it('disables video target group in Chrome extension mode', () => {
    isVideoDisabledMock.mockReturnValue(true)
    const wrapper = mount(MediaHandoffMenu, {
      props: { source: { assetId: 'img_123' } },
      global: { stubs },
    })
    const options = wrapper.findComponent({ name: 'NDropdown' }).props('options') as Array<{ key: string; disabled?: boolean }>
    const videoGroup = options.find((o) => o.key === 'video-group')
    expect(videoGroup?.disabled).toBe(true)
  })
})
