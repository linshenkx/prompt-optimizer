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
})
