import { describe, expect, it } from 'vitest'
import { parseModelJsonObject } from '../../../src/utils/model-response-json'

describe('parseModelJsonObject', () => {
  it('ignores braces in prose after an unfenced JSON object', () => {
    const raw = '{"prompt": "a cat at dusk"}\nTip: replace {subject} with your own subject.'
    expect(parseModelJsonObject(raw)).toEqual({ prompt: 'a cat at dusk' })
  })

  it('keeps braces inside JSON strings', () => {
    const raw = 'Result: {"prompt": "use \\"}\\" and {x}"} done'
    expect(parseModelJsonObject(raw)).toEqual({ prompt: 'use "}" and {x}' })
  })

  it('keeps backtick code fences inside fenced JSON string values', () => {
    const snippet = ['```json', '{"a": 1}', '```'].join('\n')
    const raw = [
      'Here is the extracted prompt:',
      '```json',
      JSON.stringify({ prompt: `Explain ${snippet}`, style: 'clean' }),
      '```',
      'Note: replace {placeholder} before running.',
    ].join('\n')
    expect(parseModelJsonObject(raw)).toEqual({
      prompt: `Explain ${snippet}`,
      style: 'clean',
    })
  })
})
