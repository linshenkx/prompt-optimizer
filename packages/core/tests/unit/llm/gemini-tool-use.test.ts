import { afterEach, describe, expect, it, vi } from 'vitest'
import { GeminiAdapter } from '../../../src/services/llm/adapters/gemini-adapter'
import type { Message, TextModelConfig } from '../../../src/services/llm/types'
import type { ToolCall } from '../../../src/services/prompt/types'
import { TemplateProcessor } from '../../../src/services/template/processor'

describe('Gemini tool turns', () => {
  const adapter = new GeminiAdapter()
  const config: TextModelConfig = {
    id: 'local', name: 'Local', enabled: true,
    providerMeta: adapter.getProvider(), modelMeta: adapter.buildDefaultModel('gemini-3-flash'),
    connectionConfig: { apiKey: 'test-key', baseURL: 'http://127.0.0.1:9931' },
    paramOverrides: {},
  }
  const prompt: Message = { role: 'user', content: 'Compare two files' }
  const tools = [{ type: 'function' as const, function: { name: 'read' } }]
  const calls = [
    { functionCall: { id: 'a', name: 'read', args: { file: 'first' } }, thoughtSignature: 'c2ln' },
    { functionCall: { id: 'b', name: 'read', args: { file: 'second' } } },
  ]

  afterEach(() => { vi.unstubAllGlobals() })

  it.each(['plain', 'stream', 'tools'])('replays signed parallel calls in call order via the SDK (%s)', async mode => {
    const frame = (parts: unknown[]) => ({ candidates: [{ content: { role: 'model', parts } }] })
    const stream = (parts: unknown[]) => new Response('data: ' + JSON.stringify(frame(parts)) + '\n\n', {
      headers: { 'content-type': 'text/event-stream' },
    })
    const transport = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(stream(calls))
      .mockResolvedValueOnce(mode === 'plain' ? Response.json(frame([{ text: 'Done' }])) : stream([{ text: 'Done' }]))
    vi.stubGlobal('fetch', transport)
    const handlers = { onToken: vi.fn(), onToolCall: vi.fn(), onComplete: vi.fn(), onError: vi.fn() }
    await adapter.sendMessageStreamWithTools([prompt], config, tools, handlers)
    const emitted: ToolCall[] = handlers.onComplete.mock.calls[0][0].toolCalls
    expect(emitted.map(call => call.geminiThoughtSignature)).toEqual(['c2ln', undefined])
    expect(handlers.onToolCall.mock.calls).toEqual(emitted.map(call => [call]))

    const history = TemplateProcessor.processConversationMessages([
      { role: 'system', content: 'Instructions' }, prompt,
      { role: 'assistant', content: '', tool_calls: JSON.parse(JSON.stringify(emitted)) },
      { role: 'tool', tool_call_id: 'b', content: '' },
      { role: 'tool', tool_call_id: 'a', content: '{{value}}' },
      { role: 'assistant', content: 'Checking', tool_calls: [
        { id: 'c', type: 'function', function: { name: 'list', arguments: '{}' } },
      ] },
      { role: 'tool', tool_call_id: 'c', content: 'third result' },
    ], { value: 'first result' })
    if (mode === 'plain') await adapter.sendMessage(history, config)
    else if (mode === 'stream') await adapter.sendMessageStream(history, config, handlers)
    else await adapter.sendMessageStreamWithTools(history, config, tools, handlers)

    const request = JSON.parse(String(transport.mock.calls[1][1]?.body))
    expect(request.contents).toEqual([
      { role: 'user', parts: [{ text: prompt.content }] },
      { role: 'model', parts: calls },
      { role: 'user', parts: [
        { functionResponse: { id: 'a', name: 'read', response: { output: 'first result' } } },
        { functionResponse: { id: 'b', name: 'read', response: { output: '' } } },
      ] },
      { role: 'model', parts: [{ text: 'Checking' }, { functionCall: { id: 'c', name: 'list', args: {} } }] },
      { role: 'user', parts: [{ functionResponse: { id: 'c', name: 'list', response: { output: 'third result' } } }] },
    ])
    expect(request.systemInstruction.parts).toEqual([{ text: 'Instructions' }])
    expect(handlers.onError).not.toHaveBeenCalled()
  })

  it('rejects malformed arguments and unpaired results before sending history', async () => {
    const transport = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ candidates: [] }))
    vi.stubGlobal('fetch', transport)
    const assistant = (args: string): Message => ({
      role: 'assistant', content: '', tool_calls: [
        { id: 'a', type: 'function', function: { name: 'read', arguments: args } },
      ],
    })
    const reply: Message = { role: 'tool', tool_call_id: 'a', content: 'result' }
    for (const args of ['{', '[]', 'null']) {
      await expect(adapter.sendMessage([prompt, assistant(args), reply], config)).rejects.toThrow('Tool arguments')
    }
    for (const turn of [
      [reply],
      [assistant('{}')],
      [assistant('{}'), { ...reply, tool_call_id: 'b' }],
      [assistant('{}'), reply, reply],
      [assistant('{}'), reply, { ...reply, tool_call_id: 'orphan' }],
    ]) {
      await expect(adapter.sendMessage([prompt, ...turn], config)).rejects.toThrow('tool_call_id')
    }
    expect(transport).not.toHaveBeenCalled()
  })
})
