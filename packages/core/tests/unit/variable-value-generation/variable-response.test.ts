import { describe, expect, it } from 'vitest'
import type { ILLMService } from '../../../src/services/llm/types'
import type { IModelManager, TextModelConfig } from '../../../src/services/model/types'
import type { ITemplateManager } from '../../../src/services/template/types'
import { template as extractionTemplate } from '../../../src/services/template/default-templates/variable-extraction/extraction_en'
import { template as generationTemplate } from '../../../src/services/template/default-templates/variable-value-generation/generation_en'
import { createVariableExtractionService } from '../../../src/services/variable-extraction/service'
import { createVariableValueGenerationService } from '../../../src/services/variable-value-generation/service'

const snippet = ['```json', '{"message": "Hello"}', '```'].join('\n')
const promptContent = 'Explain this example: ' + snippet

function services(content: string) {
  const sendMessage: ILLMService['sendMessage'] = async () => content
  const llm = { sendMessage } as ILLMService
  const models = { getModel: async (id: string) => ({ id }) as TextModelConfig } as IModelManager
  const templates = {
    getTemplate: async (id: string) =>
      id === extractionTemplate.id ? extractionTemplate : generationTemplate,
  } as ITemplateManager
  return {
    extraction: createVariableExtractionService(llm, models, templates),
    generation: createVariableValueGenerationService(llm, models, templates),
  }
}

describe.each(['raw', 'fenced'])('Markdown in %s variable responses', (format) => {
  const response = (data: object) => {
    const json = JSON.stringify(data)
    return format === 'raw' ? json : ['```json', json, '```'].join('\n')
  }

  it('preserves the exact source text of an extracted code example', async () => {
    const position = { originalText: snippet, occurrence: 1 }
    const variable = { name: 'example', value: snippet, position, reason: 'Input to explain' }
    const { extraction } = services(response({ variables: [variable], summary: 'Done' }))
    const result = await extraction.extract({ promptContent, extractionModelKey: 'model-1' })
    expect(result.variables).toMatchObject([variable])
  })

  it('keeps the generated example and the fields after it', async () => {
    const value = { name: 'example', value: snippet, reason: 'JSON example' }
    const { generation } = services(response({ values: [value], summary: 'Done' }))
    const result = await generation.generate({
      promptContent: 'Explain {{example}}',
      generationModelKey: 'model-1',
      variables: [{ name: 'example', source: 'test' }],
    })
    expect(result.values).toMatchObject([value])
    expect(result.summary).toBe('Done')
  })
})

it('still repairs the first JSON block when the model adds prose and another example', async () => {
  const { extraction } = services([
    'Result:',
    '```JSON',
    '{"variables": [], "summary": "No variables",}',
    '```',
    'Example:',
    '```json {"variables": [], "summary": "Example"} ```',
  ].join('\r\n'))
  const result = await extraction.extract({ promptContent, extractionModelKey: 'model-1' })
  expect(result.summary).toBe('No variables')
})
