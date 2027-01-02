import { defineComponent, reactive, ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routerKey } from 'vue-router'
import { CompareService, createArenaState } from '@prompt-optimizer/core'
import ArenaWorkspace from '../../../src/components/arena-mode/ArenaWorkspace.vue'
import { beginOutputStream } from '../../../src/utils/output-document'
import { prepareMarkdownOutput } from '../../../src/utils/markdown-output'
import { installMarkdownWorker } from '../support/markdown-worker'

const { current, toastError } = vi.hoisted(() => ({ current: { store: null as any }, toastError: vi.fn() }))
vi.mock('../../../src/stores/session/useArenaSession', () => ({ useArenaSession: () => current.store }))
vi.mock('../../../src/composables/ui/useToast', () => ({ useToast: () => ({ error: toastError }) }))
vi.mock('../../../src/composables/image/useImageInputPreparation', () => ({
  useImageInputPreparation: () => ({ prepareInputRefs: vi.fn() }),
}))
vi.mock('../../../src/composables/variable/useTemporaryVariables', () => ({
  useTemporaryVariables: () => ({ temporaryVariables: [], setVariable: vi.fn() }),
}))
vi.mock('../../../src/components/arena-mode/useArenaModels', () => ({
  useArenaModels: () => ({
    textOptions: ref([]), selection: () => '', select: vi.fn(), compatible: () => true,
    imageGroups: () => [], videoGroups: () => [], loadImages: async () => [],
  }),
}))
vi.mock('vue-i18n', async importOriginal => ({
  ...await importOriginal<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

const Button = defineComponent({
  name: 'NButton', props: { disabled: Boolean, loading: Boolean }, emits: ['click'],
  template: '<button :disabled="disabled" :data-loading="loading" @click="$emit(\'click\')"><slot name="icon" /><slot /></button>',
})
const Output = defineComponent({
  name: 'OutputDisplay',
  props: { content: String, outputRecord: Object, loading: Boolean, streaming: Boolean, enableStop: Boolean, reasoningMode: String, showTokenUsage: Boolean },
  template: '<div class="shared-output" />',
})
const Input = defineComponent({
  name: 'TestInputSection', setup: () => ({ open: vi.fn() }),
  template: '<div><slot name="footer" :open-fullscreen="open" /></div>',
})
const routePush = vi.fn()
const render = (realOutput = false) => mount(ArenaWorkspace, {
  global: { provide: { [routerKey as symbol]: { push: routePush }, services: ref({ compareService: new CompareService() }) }, stubs: {
    NButton: Button, NCard: { template: '<div><slot /></div>' },
    NScrollbar: { template: '<div class="arena-scroll-container"><slot /></div>' },
    NText: { template: '<span><slot /></span>' }, NAlert: { template: '<div role="alert"><slot /></div>' },
    TextModelSelector: { template: '<button class="text-model-selector" />' },
    TestInputSection: Input, OutputDisplay: realOutput ? false : Output,
    OutputDisplayFullscreen: true,
    ArenaExportDialog: defineComponent({
      name: 'ArenaExportDialog', props: { show: Boolean, defaultAnonymous: Boolean }, emits: ['update:show'],
      template: '<div v-if="show" data-testid="arena-export-dialog-stub" :data-anonymous="String(defaultAnonymous)" />',
    }),
    ThemedTooltip: { template: '<div><slot /><slot name="content" /></div>' },
    PromptGardenInspirationPopover: true, PromptGardenImportDialog: true,
    AppPreviewImageGroup: { template: '<div><slot /></div>' }, MediaHandoffMenu: true, ArenaImage: true,
  } },
})

describe('Arena shared workspace presentation', () => {
  afterEach(() => vi.unstubAllGlobals())
  beforeEach(() => {
    vi.clearAllMocks()
    installMarkdownWorker(vi, prepareMarkdownOutput)
    const state = reactive(createArenaState())
    state.prompt = 'Local task'
    state.contestants.forEach(column => { column.configKey = 'local'; column.modelId = 'local-model' })
    current.store = reactive({
      state, configurations: { image: [], text: [], video: [] }, saveError: '',
      get running() { return Object.values(state.results).some(result => result.status === 'running') },
      busy: (id: string) => state.results[id]?.status === 'running',
      cancellable: (id: string) => state.results[id]?.model.kind === 'text',
      isStale: () => false,
      resolveConfig: () => undefined,
      refreshConfigs: vi.fn(async () => {}), saveSession: vi.fn(async () => {}),
      run: vi.fn(async () => {}), runAll: vi.fn(async () => {}),
      addContestant: vi.fn(), removeContestant: vi.fn(),
    })
  })

  const setResult = (kind: 'text' | 'image', status = 'running', error?: string) => {
    const column = current.store.state.contestants[0]
    column.kind = kind
    current.store.state.results[column.id] = {
      model: { ...column }, status, error, output: { result: error ? 'partial output' : '', reasoning: '' }, images: [],
    }
    return column.id
  }

  it('reuses Garden discovery and imports into the Arena without running a model', async () => {
    const wrapper = render()
    const garden = wrapper.findComponent({ name: 'PromptGardenInspirationPopover' })
    expect(garden.props('mode')).toBe('arena')
    garden.vm.$emit('apply', { importCode: 'ZH-BM-001', exampleId: null, subModeKey: 'basic-user' })
    expect(routePush).toHaveBeenCalledWith({ path: '/arena', query: { importCode: 'ZH-BM-001', subModeKey: 'arena' } })
    expect(current.store.runAll).not.toHaveBeenCalled()
    setResult('text'); await wrapper.vm.$nextTick()
    expect(garden.props('disabled')).toBe(true)
    garden.vm.$emit('apply', { importCode: 'ZH-BM-002' })
    expect(routePush).toHaveBeenCalledTimes(1)
    wrapper.unmount()
  })

  it('uses the existing result component for an untested column and runs its selected model', async () => {
    const wrapper = render()
    const outputs = wrapper.findAllComponents(Output)
    expect(outputs).toHaveLength(2)
    expect(outputs[0].props()).toMatchObject({ content: '', loading: false, streaming: false })
    await wrapper.find('.column-run').trigger('click')
    expect(current.store.run).toHaveBeenCalledWith(current.store.state.contestants[0].id)
    wrapper.unmount()
  })

  it('shows streamed reasoning before the answer and keeps it accessible after completion and remount', async () => {
    const id = setResult('text')
    const result = current.store.state.results[id]
    const stream = beginOutputStream(result.output)
    const wrapper = render(true)
    try {
      expect(wrapper.text()).not.toContain('common.reasoning')
      stream.onReasoningToken('Preparing the SVG')
      await flushPromises()
      expect(wrapper.text()).toContain('common.reasoning')
      expect(wrapper.get('.reasoning-content').text()).toContain('Preparing the SVG')
      stream.onToken('Final answer')
    } finally {
      stream.finish()
      result.status = 'success'
      wrapper.unmount()
    }

    const restored = render(true)
    try {
      expect(restored.text()).toContain('common.reasoning')
      await restored.get('.n-collapse-item__header-main').trigger('click')
      await flushPromises()
      expect(restored.get('.reasoning-content .markdown-content').text()).toContain('Preparing the SVG')
    } finally { restored.unmount() }
  })

  it('keeps the run action loading while the shared result owns text-stream cancellation', () => {
    setResult('text')
    const wrapper = render()
    expect(wrapper.find('.column-run').attributes('disabled')).toBeDefined()
    expect(wrapper.findComponent('.column-run').props('loading')).toBe(true)
    expect(wrapper.findComponent(Output).props()).toMatchObject({ loading: true, streaming: true, enableStop: true })
    wrapper.unmount()
  })

  it('shows the shared loading state for image generation without offering unsupported cancellation', () => {
    setResult('image')
    const wrapper = render()
    expect(wrapper.findComponent(Output).props()).toMatchObject({ loading: true, streaming: false, enableStop: false })
    expect(wrapper.findComponent('.column-run').props('loading')).toBe(true)
    wrapper.unmount()
  })

  it('keeps a failed column error and partial output visible through the same result component', () => {
    setResult('text', 'error', 'Local provider rejected the request')
    const wrapper = render()
    expect(wrapper.find('[role="alert"]').text()).toBe('Local provider rejected the request')
    expect(wrapper.findComponent(Output).props()).toMatchObject({ content: 'partial output', loading: false })
    wrapper.unmount()
  })

  it('uses the existing toast feedback for a failed model refresh', async () => {
    current.store.refreshConfigs.mockRejectedValueOnce(new Error('Local catalog unavailable'))
    const wrapper = render()
    await flushPromises()
    expect(toastError).toHaveBeenCalledWith('Local catalog unavailable')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('masks models in blind mode without mutating persisted order, reveals, and passes anonymity to export', async () => {
    const originalOrder = current.store.state.contestants.map((c: any) => c.id)
    const wrapper = render()
    await wrapper.get('[data-testid="arena-blind-toggle"]').trigger('click')
    expect(wrapper.findAll('.text-model-selector')).toHaveLength(0)
    expect(wrapper.findAll('[data-testid="arena-blind-label"]').map((el) => el.text())).toEqual([
      'arena.blind.modelLabel',
      'arena.blind.modelLabel',
    ])
    expect(current.store.state.contestants.map((c: any) => c.id)).toEqual(originalOrder)

    await wrapper.get('[data-testid="arena-export-open"]').trigger('click')
    expect(wrapper.get('[data-testid="arena-export-dialog-stub"]').attributes('data-anonymous')).toBe('true')

    await wrapper.get('[data-testid="arena-blind-reveal"]').trigger('click')
    expect(wrapper.findAll('.text-model-selector')).toHaveLength(2)
    expect(wrapper.find('[data-testid="arena-blind-bar"]').exists()).toBe(true)

    await wrapper.get('[data-testid="arena-blind-exit"]').trigger('click')
    expect(wrapper.find('[data-testid="arena-blind-bar"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('renders Arena telemetry metrics footer for completed text and image results', () => {
    const [textCol, imageCol] = current.store.state.contestants
    textCol.kind = 'text'
    imageCol.kind = 'image'
    current.store.state.results[textCol.id] = {
      model: { ...textCol }, status: 'success', startedAt: 1000, firstTokenAt: 1500, completedAt: 3500,
      output: { result: 'ok', reasoning: '', tokenUsage: { inputTokens: 10, outputTokens: 100, cachedInputTokens: null, totalTokens: 110 } },
      images: [],
    }
    current.store.state.results[imageCol.id] = {
      model: { ...imageCol }, status: 'success', startedAt: 1000, completedAt: 5200,
      output: { result: '', reasoning: '' },
      images: [{ id: 'img-1', _type: 'image-ref' }],
    }
    const wrapper = render()
    const metricFooters = wrapper.findAll('[data-testid="arena-result-metrics"]')
    expect(metricFooters).toHaveLength(2)
    expect(metricFooters[0].find('[data-testid="arena-metric-ttft"]').exists()).toBe(true)
    expect(metricFooters[0].find('[data-testid="arena-metric-duration"]').text()).toBe('2.50s')
    expect(metricFooters[0].find('[data-testid="arena-metric-speed"]').exists()).toBe(true)
    expect(metricFooters[0].find('[data-testid="arena-metric-tokens"]').exists()).toBe(true)
    expect(metricFooters[1].find('[data-testid="arena-metric-ttft"]').exists()).toBe(false)
    expect(metricFooters[1].find('[data-testid="arena-metric-duration"]').text()).toBe('4.20s')
    wrapper.unmount()
  })
})
