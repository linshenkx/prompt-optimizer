import { afterEach, describe, expect, it, vi } from 'vitest'
import { AnthropicAdapter } from '../../../src/services/llm/adapters/anthropic-adapter'
import type { Message, TextModelConfig, ToolCall } from '../../../src/services/llm/types'

describe('Anthropic tool turns', () => {
  const adapter = new AnthropicAdapter()
  const config: TextModelConfig = {
    id: 'local', name: 'Local', enabled: true,
    providerMeta: adapter.getProvider(), modelMeta: adapter.buildDefaultModel('local-model'),
    connectionConfig: { apiKey: 'test-key', baseURL: 'http://127.0.0.1:9931/v1' },
    paramOverrides: {},
  }
  const calls: ToolCall[] = [
    { type: 'function', id: 'a', function: { name: 'read', arguments: '{"id":2}' } },
    { type: 'function', id: 'b', function: { name: 'read', arguments: '{}' } },
  ]
  const prompt: Message = { role: 'user', content: 'Compare' }
  const message = {
    id: 'm1', type: 'message', role: 'assistant', model: 'local-model', content: [],
    stop_reason: null, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 0 },
  }

  afterEach(() => { vi.unstubAllGlobals() })

  it('streams text and emits each completed tool block once through the SDK', async () => {
    const events = [
      { type: 'message_start', message },
      { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
      { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: 'Checking' } },
      { type: 'content_block_stop', index: 0 },
      { type: 'content_block_start', index: 1, content_block: { type: 'tool_use', id: 'a', name: 'read', input: {} } },
      ...['{"id":', '2}', ' '].map(partial_json => ({
        type: 'content_block_delta', index: 1, delta: { type: 'input_json_delta', partial_json },
      })),
      { type: 'content_block_stop', index: 1 },
      { type: 'content_block_start', index: 2, content_block: { type: 'tool_use', id: 'b', name: 'read', input: {} } },
      { type: 'content_block_stop', index: 2 },
      { type: 'message_delta', delta: { stop_reason: 'tool_use', stop_sequence: null }, usage: { output_tokens: 8 } },
      { type: 'message_stop' },
    ]
    const body = events.map(event => 'event: ' + event.type + '\ndata: ' + JSON.stringify(event) + '\n\n').join('')
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { headers: { 'content-type': 'text/event-stream' } })))
    const handlers = { onToken: vi.fn(), onToolCall: vi.fn(), onComplete: vi.fn(), onError: vi.fn() }

    await adapter.sendMessageStreamWithTools([prompt], config, [
      { type: 'function', function: { name: 'read', parameters: { type: 'object', properties: { id: { type: 'number' } } } } },
    ], handlers)

    expect(handlers.onToken).toHaveBeenCalledWith('Checking')
    expect(handlers.onToolCall.mock.calls).toEqual(calls.map(call => [call]))
    expect(handlers.onComplete).toHaveBeenCalledWith(expect.objectContaining({ content: 'Checking', toolCalls: calls }))
  })

  it('replays parallel results as one user turn, including empty text and reverse completion order', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      ...message, content: [{ type: 'text', text: 'Done' }], stop_reason: 'end_turn',
    }))
    vi.stubGlobal('fetch', transport)
    await adapter.sendMessage([
      { role: 'system', content: 'Instructions' }, prompt,
      { role: 'assistant', content: '', tool_calls: calls },
      { role: 'tool', tool_call_id: 'b', content: '' },
      { role: 'tool', tool_call_id: 'a', content: 'two' },
      { role: 'assistant', content: 'Once more', tool_calls: [{ ...calls[1], id: 'c' }] },
      { role: 'tool', tool_call_id: 'c', content: 'three' },
    ], config)

    expect(JSON.parse(String(transport.mock.calls[0][1]?.body))).toMatchObject({
      system: 'Instructions',
      messages: [
        prompt,
        { role: 'assistant', content: [
          { type: 'tool_use', id: 'a', name: 'read', input: { id: 2 } },
          { type: 'tool_use', id: 'b', name: 'read', input: {} },
        ] },
        { role: 'user', content: [
          { type: 'tool_result', tool_use_id: 'b', content: '' },
          { type: 'tool_result', tool_use_id: 'a', content: 'two' },
        ] },
        { role: 'assistant', content: [
          { type: 'text', text: 'Once more' },
          { type: 'tool_use', id: 'c', name: 'read', input: {} },
        ] },
        { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'c', content: 'three' }] },
      ],
    })
  })

  it('rejects malformed history before making a request', async () => {
    const transport = vi.fn()
    vi.stubGlobal('fetch', transport)
    for (const value of ['{"unfinished":', '[]']) {
      const call = { ...calls[0], function: { name: 'read', arguments: value } }
      await expect(adapter.sendMessage([
        prompt, { role: 'assistant', content: '', tool_calls: [call] },
      ], config)).rejects.toThrow('Tool arguments')
    }
    await expect(adapter.sendMessage([
      prompt, { role: 'tool', content: 'unpaired' },
    ], config)).rejects.toThrow('tool_call_id')
    expect(transport).not.toHaveBeenCalled()
  })
})
