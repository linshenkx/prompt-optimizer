import { afterEach, describe, expect, it } from 'vitest'
import { flushPromises, mount, shallowMount, type VueWrapper } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import VariableImporter from '../../../src/components/variable/VariableImporter.vue'
import VariableManagerModal from '../../../src/components/variable/VariableManagerModal.vue'

const wrappers: VueWrapper[] = []
afterEach(() => { wrappers.splice(0).forEach(wrapper => wrapper.unmount()) })

function exportVariables(variables: Record<string, string>, format: 'csv' | 'txt' = 'csv'): string {
  const wrapper = shallowMount(VariableManagerModal, { props: { visible: true, variableManager: {
    variableManager: ref({ resolveAllVariables: () => variables, getVariableSource: () => 'custom' }),
  } as any } })
  wrappers.push(wrapper)
  const vm = wrapper.vm as any
  vm.exportFormat = format
  return vm.getExportPreview()
}

function exportCsv(variables: Record<string, string>): string {
  return exportVariables(variables, 'csv')
}

async function importText(text: string, format: 'csv' | 'txt' = 'csv') {
  const wrapper = shallowMount(VariableImporter, { props: { show: true } })
  wrappers.push(wrapper)
  const vm = wrapper.vm as any
  vm.activeMethod = 'text'
  vm.textFormat = format
  await nextTick()
  vm.importText = text
  await nextTick()
  vm.importVariables()
  return { imported: wrapper.emitted('import')?.[0][0], error: vm.error as string }
}

async function importFile(text: string, fileName = 'variables.csv', type = 'text/csv') {
  const wrapper = shallowMount(VariableImporter, { props: { show: true } })
  wrappers.push(wrapper)
  const vm = wrapper.vm as any
  vm.handleFile(new File([text], fileName, { type }))
  await expect.poll(() => vm.importText).toBe(text)
  await flushPromises()
  vm.importVariables()
  return { imported: wrapper.emitted('import')?.[0][0], error: vm.error as string }
}

describe('VariableImporter CSV', () => {
  const variables = {
    tone: 'Write in a friendly, concise tone',
    json: '{"name": "test", "tags": ["a", "b"]}',
    steps: 'First line, with a comma\n\n"Quoted" second line\n',
    padded: '  keep the spaces  ',
    empty: '',
    'النبرة': 'ودّية، ومختصرة, وواضحة',
    '变量名': '第一行\n第二行',
    'say"hi"': 'a name with quotes',
  }

  it('reads back every variable from the CSV export file', async () => {
    expect(await importFile(exportCsv(variables))).toEqual({ imported: variables, error: '' })
  })

  it('reads the same export pasted as text', async () => {
    expect(await importText(exportCsv(variables))).toEqual({ imported: variables, error: '' })
  })

  it('reads Windows line endings and spaces around quoted cells', async () => {
    const { imported } = await importText('"name", "value" \r\n"tone", "calm, short" \r\n"unit",cm\r\n')
    expect(imported).toEqual({ tone: 'calm, short', unit: 'cm' })
  })

  it('keeps hand-written rows without quotes working', async () => {
    const { imported } = await importText('id,Key,Val\n1, project , phone value \n\n2,size,5 inch')
    expect(imported).toEqual({ project: 'phone value', size: '5 inch' })
  })

  it('keeps quotes inside a value that is not quoted itself', async () => {
    const { imported } = await importText('name,value\nsize,5" screen\ngreeting,say "hi"')
    expect(imported).toEqual({ size: '5" screen', greeting: 'say "hi"' })
  })

  it('refuses a file with an unclosed quote instead of dropping the rows after it', async () => {
    const { imported, error } = await importText('name,value\nfirst,"no end\nsecond,kept')
    expect(imported).toBeUndefined()
    expect(error).toBe('File parse failed')
  })

  it.each(['foo bar', '1st', '{{tone}}', '__proto__'])('refuses the invalid name %s', async (name) => {
    const { imported, error } = await importText(`name,value\n"${name}",x`)
    expect(imported).toBeUndefined()
    expect(error).toContain(name)
  })
})

describe('VariableImporter TXT', () => {
  const txtVariables = {
    url: 'https://example.com:8080/path?a=1&b=2',
    tone: 'Style: friendly, concise',
    json: '{"name": "test", "port": 8080}',
    empty: '',
    '变量名': '中文:带冒号=值',
  }

  it('reads back single-line variables from the TXT export file and pasted text', async () => {
    const exported = exportVariables(txtVariables, 'txt')
    expect(await importFile(exported, 'variables.txt', 'text/plain')).toEqual({ imported: txtVariables, error: '' })
    expect(await importText(exported, 'txt')).toEqual({ imported: txtVariables, error: '' })
  })

  it('splits on the earliest separator among =, :, and tab', async () => {
    const { imported, error } = await importText(
      '# comment\nendpoint:https://example.com?a=1\ntab_key\tval=1:2\nempty=\n',
      'txt',
    )
    expect(error).toBe('')
    expect(imported).toEqual({
      endpoint: 'https://example.com?a=1',
      tab_key: 'val=1:2',
      empty: '',
    })
  })

  it.each(['foo bar', '1st', '__proto__'])('refuses the invalid TXT name %s', async (name) => {
    const { imported, error } = await importText(`${name}=value`, 'txt')
    expect(imported).toBeUndefined()
    expect(error).toContain(name)
  })

  it('displays saveError even when not in compact mobile layout', () => {
    const ModalStub = { template: '<div><slot /><slot name="footer" /></div>' }
    const wrapper = mount(VariableImporter, {
      props: { show: true, saveError: 'Variable value too long' },
      global: {
        stubs: {
          NModal: ModalStub,
          AdaptiveModal: ModalStub,
        },
      },
    })
    wrappers.push(wrapper)
    expect(wrapper.text()).toContain('Variable value too long')
  })
})
