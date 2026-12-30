import { describe, expect, it, vi } from 'vitest'
import { DataImportExportManager } from '../../../src/services/DataImportExportManager'

describe('DataImportExportManager', () => {
  it('imports the internal standard format from clipboard and file without dropping fields', async () => {
    const data = {
      messages: [{ role: 'user' as const, content: 'hello' }],
      tools: [
        {
          type: 'function' as const,
          function: { name: 'lookup', parameters: { type: 'object' } },
        },
      ],
      model: 'gpt-test',
      metadata: {
        source: 'manual' as const,
        origin: 'import_export_dialog',
        nested: { keep: true },
      },
    }
    const manager = new DataImportExportManager()

    expect(manager.detectFormat(data)).toBe('standard')
    expect(manager.importFromClipboard(JSON.stringify(data))).toEqual({
      success: true,
      data,
    })
    await expect(
      manager.importFromFile(new File([JSON.stringify(data)], 'standard-prompt.json', { type: 'application/json' })),
    ).resolves.toEqual({ success: true, data })
  })

  it('keeps model requests without internal metadata on the OpenAI path', () => {
    const manager = new DataImportExportManager()
    const data = {
      model: 'gpt-test',
      messages: [{ role: 'user', content: 'hello' }],
    }

    expect(manager.detectFormat(data)).toBe('openai')
    expect(manager.importFromClipboard(JSON.stringify(data)).success).toBe(true)
  })

  const textParts = [
    { type: 'text', text: 'Summarize this:' },
    { type: 'text', text: '{{article}}' },
  ]
  const mixedParts = [
    { type: 'text', text: 'What is this?' },
    { type: 'image_url', image_url: { url: 'https://example.com/cat.png' } },
  ]

  it.each([
    ['openai', (messages: unknown[]) => ({ model: 'gpt-test', messages })],
    ['langfuse', (messages: unknown[]) => ({ id: 'trace-1', input: { messages } })],
    ['conversation', (messages: unknown[]) => messages],
  ])('imports message content parts and null content from the %s format', (format, wrap) => {
    const manager = new DataImportExportManager()
    const toolCalls = [
      { id: 'call-1', type: 'function', function: { name: 'lookup', arguments: '{}' } },
    ]
    const data = wrap([
      { role: 'user', content: textParts },
      { role: 'assistant', content: null, tool_calls: toolCalls },
      { role: 'user', content: mixedParts },
    ])

    expect(manager.detectFormat(data)).toBe(format)
    expect(manager.importFromClipboard(JSON.stringify(data)).data?.messages).toEqual([
      { role: 'user', content: 'Summarize this:\n{{article}}' },
      { role: 'assistant', content: '', tool_calls: toolCalls },
      { role: 'user', content: JSON.stringify(mixedParts) },
    ])
  })

  it.each([
    ['openai', (messages: unknown[]) => ({ model: 'gpt-test', messages })],
    ['langfuse', (messages: unknown[]) => ({ id: 'trace-1', input: { messages } })],
    ['conversation', (messages: unknown[]) => messages],
  ])('imports developer messages as system messages from the %s format', (format, wrap) => {
    const manager = new DataImportExportManager()
    const data = wrap([
      { role: 'developer', content: 'Answer in French.' },
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: 'bonjour' },
    ])

    expect(manager.detectFormat(data)).toBe(format)
    expect(manager.importFromClipboard(JSON.stringify(data)).data?.messages).toEqual([
      { role: 'system', content: 'Answer in French.' },
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: 'bonjour' },
    ])
  })

  it('marks standard exports so model and metadata round-trip unambiguously', async () => {
    const manager = new DataImportExportManager()
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    const data = {
      model: 'gpt-test',
      messages: [{ role: 'user' as const, content: 'hello' }],
      metadata: { source: 'manual' as const, custom: 'keep' },
    }

    await expect(manager.exportToClipboard(data, 'standard')).resolves.toBe(true)
    const exported = JSON.parse(writeText.mock.calls[0][0])

    expect(exported).toEqual({ ...data, format: 'prompt-optimizer-standard' })
    expect(manager.detectFormat(exported)).toBe('standard')
    expect(manager.importFromClipboard(JSON.stringify(exported))).toEqual({
      success: true,
      data: exported,
    })
  })

  it.each([
    { request_id: 'request-1' },
    null,
  ])('keeps OpenAI requests with metadata on the OpenAI path: $metadata', (metadata) => {
    const manager = new DataImportExportManager()
    const data = {
      model: 'gpt-test',
      messages: [{ role: 'user', content: 'hello' }],
      metadata,
    }

    expect(manager.detectFormat(data)).toBe('openai')
    expect(manager.importFromClipboard(JSON.stringify(data)).success).toBe(true)
  })

  it('accepts array tool parameters supported by the existing editor contract', () => {
    const manager = new DataImportExportManager()
    const data = {
      messages: [{ role: 'user' as const, content: 'hello' }],
      tools: [{ type: 'function' as const, function: { name: 'lookup', parameters: [] } }],
    }

    expect(manager.importFromClipboard(JSON.stringify(data))).toEqual({ success: true, data })
  })

  it('accepts an empty internal workspace', () => {
    const manager = new DataImportExportManager()
    const data = { messages: [], metadata: { source: 'manual' as const } }

    expect(manager.importFromClipboard(JSON.stringify(data))).toEqual({ success: true, data })
  })

  it.each([
    { messages: [{ role: 'invalid', content: 'hello' }] },
    { messages: [{ role: 'user', content: 42 }] },
  ])('rejects malformed internal messages: $messages', (data) => {
    const manager = new DataImportExportManager()

    expect(manager.importFromClipboard(JSON.stringify(data))).toEqual(
      expect.objectContaining({ success: false }),
    )
  })

  it.each([
    { tools: { invalid: true } },
    { tools: [{ type: 'function', function: { parameters: {} } }] },
    { metadata: 'invalid' },
    { metadata: { source: 123 } },
    { metadata: { source: 'invalid' } },
    { metadata: { timestamp: 42 } },
    { metadata: { template_info: 'invalid' } },
    { metadata: { template_info: { name: 42 } } },
    { metadata: { template_info: { version: 42 } } },
    { metadata: { template_info: { variables: [1] } } },
    { model: null },
    { temperature: 'hot' },
    { max_tokens: 'many' },
    { top_p: 'high' },
    { frequency_penalty: 'high' },
    { presence_penalty: 'high' },
    { stop: [42] },
    { stream: 'yes' },
  ])('rejects malformed internal fields: $tools $metadata $model', (fields) => {
    const manager = new DataImportExportManager()
    const data = {
      messages: [{ role: 'user', content: 'hello' }],
      ...fields,
    }

    expect(manager.importFromClipboard(JSON.stringify(data))).toEqual(
      expect.objectContaining({ success: false }),
    )
  })

  it('appends .json on exportToFile and imports the exported filename back', async () => {
    const manager = new DataImportExportManager()
    const data = {
      messages: [{ role: 'user' as const, content: 'roundtrip' }],
      metadata: { source: 'manual' as const, origin: 'import_export_dialog' },
    }
    const click = vi.fn()
    let downloadedName = ''
    let exportedBlob: Blob | null = null
    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      exportedBlob = blob as Blob
      return 'blob:test'
    })
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const originalCreateElement = document.createElement.bind(document)
    const createElement = vi.spyOn(document, 'createElement').mockImplementation(((tagName: string) => {
      const el = originalCreateElement(tagName)
      if (tagName === 'a') {
        Object.defineProperty(el, 'download', {
          set(value: string) { downloadedName = value },
          get() { return downloadedName },
        })
        el.click = click
      }
      return el
    }) as typeof document.createElement)

    try {
      manager.exportToFile(data, 'standard', 'context-export-123')
      expect(downloadedName).toBe('context-export-123.json')
      expect(click).toHaveBeenCalledOnce()
      expect(exportedBlob).not.toBeNull()

      const exportedText = await exportedBlob!.text()
      const file = new File([exportedText], downloadedName, { type: 'application/json' })
      const imported = await manager.importFromFile(file)
      expect(imported.success).toBe(true)
      expect(imported.data?.messages).toEqual(data.messages)
    } finally {
      createObjectURL.mockRestore()
      revokeObjectURL.mockRestore()
      createElement.mockRestore()
    }
  })

  it('accepts .txt files containing JSON and rejects unsupported extensions', async () => {
    const manager = new DataImportExportManager()
    const data = { messages: [{ role: 'user' as const, content: 'from txt' }] }

    await expect(
      manager.importFromFile(new File([JSON.stringify(data)], 'context.txt', { type: 'text/plain' })),
    ).resolves.toEqual({ success: true, data })

    await expect(
      manager.importFromFile(new File([JSON.stringify(data)], 'context.csv', { type: 'text/csv' })),
    ).resolves.toEqual(expect.objectContaining({ success: false }))
  })

  it('detects LangFuse payloads without id, LangFuse array exports, and empty-content conversations', () => {
    const manager = new DataImportExportManager()

    const langfuseWithoutId = {
      input: {
        messages: [
          { role: 'system', content: 'system prompt' },
          { role: 'user', content: 'user prompt' },
        ],
      },
      metadata: { traceId: 'abc123' },
    }
    expect(manager.detectFormat(langfuseWithoutId)).toBe('langfuse')
    expect(manager.importFromClipboard(JSON.stringify(langfuseWithoutId)).success).toBe(true)

    const langfuseArray = [
      {
        id: 'trace-1',
        input: { messages: [{ role: 'user', content: 'hello' }] },
      },
    ]
    expect(manager.detectFormat(langfuseArray)).toBe('langfuse')
    expect(manager.importFromClipboard(JSON.stringify(langfuseArray)).success).toBe(true)

    const emptyContentConversation = [
      {
        role: 'assistant',
        content: '',
        tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'search', arguments: '{}' } }],
      },
      { role: 'tool', content: '{"ok":true}', tool_call_id: 'call_1' },
    ]
    expect(manager.detectFormat(emptyContentConversation)).toBe('conversation')
    const imported = manager.importFromClipboard(JSON.stringify(emptyContentConversation))
    expect(imported.success).toBe(true)
    expect(imported.data?.messages).toHaveLength(2)
  })
})
