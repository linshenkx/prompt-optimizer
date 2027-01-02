import { describe, expect, it, vi } from 'vitest'
import {
  analyzeCustomBaseURL,
  applyCustomProtocolToConnection,
  buildProtocolCandidates,
  detectCustomProtocolDraft,
  resolveCustomProtocolKind,
  type ProviderConnection,
} from '../../../src/services/provider-connection'

function makeCustomDraft(baseURL: string, modelId?: string): ProviderConnection {
  return {
    id: 'conn_custom_1',
    familyId: 'openai-compatible',
    name: 'My Relay',
    enabled: true,
    region: 'default',
    baseURL,
    authKind: 'api-key',
    auth: { apiKey: 'sk-test' },
    capabilities: {
      text: {
        modality: 'text',
        enabled: true,
        adapterId: 'openai-compatible',
        models: modelId ? [{ legacyConfigId: 'text_custom_1', modelId, enabled: true }] : [],
        ...(modelId ? { defaultModelId: modelId } : {}),
      },
    },
    createdAt: 1,
    updatedAt: 1,
  }
}

describe('protocol-detect: URL normalization & auto protocol detection', () => {
  it('strips full copied endpoint suffixes and infers protocol hints cleanly', () => {
    const chat = analyzeCustomBaseURL('https://relay.example.com/v1/chat/completions')
    expect(chat.valid).toBe(true)
    expect(chat.normalizedBaseURL).toBe('https://relay.example.com/v1')
    expect(chat.urlHintProtocol).toBe('openai-chat')

    const responses = analyzeCustomBaseURL('https://relay.example.com/v1/responses/')
    expect(responses.normalizedBaseURL).toBe('https://relay.example.com/v1')
    expect(responses.urlHintProtocol).toBe('openai-responses')

    const anthropic = analyzeCustomBaseURL('https://claude-proxy.example.com/v1/messages')
    expect(anthropic.normalizedBaseURL).toBe('https://claude-proxy.example.com')
    expect(anthropic.urlHintProtocol).toBe('anthropic')

    const gemini = analyzeCustomBaseURL('https://gem.example.com/v1beta/models/gemini-2.5-pro:generateContent')
    expect(gemini.normalizedBaseURL).toBe('https://gem.example.com')
    expect(gemini.urlHintProtocol).toBe('gemini')

    const missingScheme = analyzeCustomBaseURL('relay.example.com/v1')
    expect(missingScheme.normalizedBaseURL).toBe('https://relay.example.com/v1')
    expect(missingScheme.schemeAdded).toBe(true)

    const localNoScheme = analyzeCustomBaseURL('127.0.0.1:4000')
    expect(localNoScheme.normalizedBaseURL).toBe('http://127.0.0.1:4000')
  })

  it('defaults scheme-less IPv6 loopback URLs to http:// instead of https://', () => {
    const withPort = analyzeCustomBaseURL('[::1]:11434/v1')
    expect(withPort.valid).toBe(true)
    expect(withPort.normalizedBaseURL).toBe('http://[::1]:11434/v1')
    expect(withPort.schemeAdded).toBe(true)

    const withoutPort = analyzeCustomBaseURL('[::1]/v1')
    expect(withoutPort.valid).toBe(true)
    expect(withoutPort.normalizedBaseURL).toBe('http://[::1]/v1')
    expect(withoutPort.schemeAdded).toBe(true)
  })

  it('rejects non-HTTP(S) schemes instead of prepending https://', () => {
    for (const raw of [
      'ftp://relay.example.com/v1',
      'ws://localhost:8080/v1',
      'file:///etc/passwd',
      'mailto:user@example.com',
      'javascript:alert(1)',
    ]) {
      const result = analyzeCustomBaseURL(raw)
      expect(result.valid, raw).toBe(false)
      expect(result.error, raw).toBe('URL must use http:// or https://')
    }

    const remoteWithPort = analyzeCustomBaseURL('relay.example.com:8443/v1')
    expect(remoteWithPort.valid).toBe(true)
    expect(remoteWithPort.normalizedBaseURL).toBe('https://relay.example.com:8443/v1')
    expect(remoteWithPort.schemeAdded).toBe(true)

    const localWithPort = analyzeCustomBaseURL('localhost:11434/v1')
    expect(localWithPort.valid).toBe(true)
    expect(localWithPort.normalizedBaseURL).toBe('http://localhost:11434/v1')
    expect(localWithPort.schemeAdded).toBe(true)
  })

  it('auto-adds /v1 candidate when missing version segment, and strips /v1 for Anthropic/Gemini', () => {
    const candidates = buildProtocolCandidates('https://relay.example.com')
    expect(candidates[0]).toMatchObject({
      protocol: 'openai-chat',
      baseURL: 'https://relay.example.com/v1',
      urlChanged: true,
    })
    expect(candidates[1]).toMatchObject({
      protocol: 'openai-chat',
      baseURL: 'https://relay.example.com',
      urlChanged: false,
    })
    expect(candidates.find((c) => c.protocol === 'anthropic')?.baseURL).toBe('https://relay.example.com')
    expect(candidates.find((c) => c.protocol === 'gemini')?.baseURL).toBe('https://relay.example.com')
  })

  it('detects missing /v1 automatically and reports normalized URL', async () => {
    const draft = makeCustomDraft('https://relay.example.com')
    const probeRunner = {
      testConnectionDraft: vi.fn(async (candidate: ProviderConnection) => {
        if (candidate.baseURL === 'https://relay.example.com/v1' && candidate.capabilities.text?.adapterId === 'openai-compatible') {
          return { ok: true, probeMode: 'models-list' as const, latencyMs: 35, discoveredModelCount: 12 }
        }
        return { ok: false, probeMode: 'models-list' as const, latencyMs: 12, error: 'HTTP 404 Not Found' }
      }),
      testModalityDraft: vi.fn(async () => ({ modality: 'text' as const, ok: false, latencyMs: 10, error: '404' })),
    }

    const res = await detectCustomProtocolDraft(draft, probeRunner)
    expect(res.ok).toBe(true)
    expect(res.protocol).toBe('openai-chat')
    expect(res.normalizedBaseURL).toBe('https://relay.example.com/v1')
    expect(res.urlChanged).toBe(true)
    expect(res.discoveredModelCount).toBe(12)
  })

  it('falls back to model test when /models is disabled and detects Anthropic protocol from pasted /v1/messages URL', async () => {
    const draft = makeCustomDraft('https://claude-relay.example.com/v1/messages', 'claude-sonnet-4-5')
    const probeRunner = {
      testConnectionDraft: vi.fn(async () => ({
        ok: false,
        probeMode: 'models-list' as const,
        latencyMs: 20,
        error: '404 models endpoint disabled',
      })),
      testModalityDraft: vi.fn(async (candidate: ProviderConnection) => {
        if (
          candidate.capabilities.text?.adapterId === 'anthropic' &&
          candidate.baseURL === 'https://claude-relay.example.com'
        ) {
          return { modality: 'text' as const, ok: true, latencyMs: 44 }
        }
        return { modality: 'text' as const, ok: false, latencyMs: 15, error: '404' }
      }),
    }

    const res = await detectCustomProtocolDraft(draft, probeRunner)
    expect(res.ok).toBe(true)
    expect(res.protocol).toBe('anthropic')
    expect(res.adapterId).toBe('anthropic')
    expect(res.normalizedBaseURL).toBe('https://claude-relay.example.com')
    expect(res.urlChanged).toBe(true)
    expect(res.probeMethod).toBe('model-test')

    const applied = applyCustomProtocolToConnection(draft, 'anthropic', res.normalizedBaseURL)
    expect(resolveCustomProtocolKind(applied)).toBe('anthropic')
    expect(applied.baseURL).toBe('https://claude-relay.example.com')
  })

  it('preserves normalized URL & protocol match when endpoint rejects API key with 401', async () => {
    const draft = makeCustomDraft('https://relay.example.com/v1/chat/completions')
    const probeRunner = {
      testConnectionDraft: vi.fn(async (candidate: ProviderConnection) => {
        if (candidate.baseURL === 'https://relay.example.com/v1') {
          return { ok: false, probeMode: 'models-list' as const, latencyMs: 22, error: '401 Incorrect API key provided' }
        }
        return { ok: false, probeMode: 'models-list' as const, latencyMs: 18, error: '404 Not Found' }
      }),
      testModalityDraft: vi.fn(async () => ({ modality: 'text' as const, ok: false, latencyMs: 10, error: '404' })),
    }

    const res = await detectCustomProtocolDraft(draft, probeRunner)
    expect(res.ok).toBe(false)
    expect(res.authRejected).toBe(true)
    expect(res.protocol).toBe('openai-chat')
    expect(res.normalizedBaseURL).toBe('https://relay.example.com/v1')
    expect(res.urlChanged).toBe(true)
  })
})
