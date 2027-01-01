import { describe, expect, it } from 'vitest'
import type { ProviderConnection } from '@prompt-optimizer/core'
import {
  buildLegacyConnectionLookup,
  groupLegacyItemsByConnection,
} from '../../../src/composables/model/useConnectionGrouping'

function makeConn(
  id: string,
  name: string,
  baseURL: string,
  apiKey: string,
  models: Array<{ legacyConfigId: string; modelId: string }>,
  defaultModelId?: string,
): ProviderConnection {
  return {
    id,
    familyId: 'openai-compatible',
    name,
    enabled: true,
    region: 'default',
    baseURL,
    authKind: 'api-key',
    auth: { apiKey },
    capabilities: {
      text: {
        modality: 'text',
        enabled: true,
        adapterId: 'openai-compatible',
        defaultModelId,
        models: models.map((m) => ({ ...m, enabled: true })),
      },
    },
    createdAt: 1,
    updatedAt: 1,
  }
}

describe('useConnectionGrouping', () => {
  it('merges multiple models from the SAME connection into one group with defaultModelId first', () => {
    const conn = makeConn(
      'conn_openai_1',
      'OpenAI',
      'https://api.openai.com/v1',
      'sk-1',
      [
        { legacyConfigId: 'text_oa_1', modelId: 'gpt-4o-mini' },
        { legacyConfigId: 'text_oa_2', modelId: 'gpt-5.6-terra' },
        { legacyConfigId: 'text_oa_3', modelId: 'gpt-5.6-luna' },
      ],
      'gpt-5.6-luna',
    )

    const lookup = buildLegacyConnectionLookup([conn], 'text')
    const items = [
      { id: 'text_oa_1', modelId: 'gpt-4o-mini', name: 'OpenAI' },
      { id: 'text_oa_2', modelId: 'gpt-5.6-terra', name: 'OpenAI' },
      { id: 'text_oa_3', modelId: 'gpt-5.6-luna', name: 'OpenAI' },
    ]

    const buckets = groupLegacyItemsByConnection(
      items,
      (i) => i.id,
      (i) => i.modelId,
      (id) => lookup.get(id),
    )

    expect(buckets).toHaveLength(1)
    expect(buckets[0].connectionId).toBe('conn_openai_1')
    expect(buckets[0].defaultModelId).toBe('gpt-5.6-luna')
    expect(buckets[0].items.map((i) => i.modelId)).toEqual([
      'gpt-5.6-luna',
      'gpt-4o-mini',
      'gpt-5.6-terra',
    ])
  })

  it('NEVER merges two distinct custom OpenAI connections even if they share the exact same name', () => {
    const connA = makeConn(
      'conn_custom_a',
      'OpenAI Compatible',
      'https://proxy-a.example.com/v1',
      'sk-key-a',
      [{ legacyConfigId: 'text_custom_a', modelId: 'gpt-4o' }],
      'gpt-4o',
    )
    const connB = makeConn(
      'conn_custom_b',
      'OpenAI Compatible',
      'https://proxy-b.example.com/v1',
      'sk-key-b',
      [{ legacyConfigId: 'text_custom_b', modelId: 'gpt-4o' }],
      'gpt-4o',
    )

    const lookup = buildLegacyConnectionLookup([connA, connB], 'text')
    const items = [
      { id: 'text_custom_a', modelId: 'gpt-4o', name: 'OpenAI Compatible' },
      { id: 'text_custom_b', modelId: 'gpt-4o', name: 'OpenAI Compatible' },
    ]

    const buckets = groupLegacyItemsByConnection(
      items,
      (i) => i.id,
      (i) => i.modelId,
      (id) => lookup.get(id),
    )

    expect(buckets).toHaveLength(2)
    expect(buckets[0].connectionId).toBe('conn_custom_a')
    expect(buckets[1].connectionId).toBe('conn_custom_b')
    expect(buckets[0].items.map((i) => i.id)).toEqual(['text_custom_a'])
    expect(buckets[1].items.map((i) => i.id)).toEqual(['text_custom_b'])
  })

  it('falls back cleanly to 1-item-per-group when connection lookup metadata is absent', () => {
    const items = [
      { id: 'legacy_1', modelId: 'm1', name: 'Legacy A' },
      { id: 'legacy_2', modelId: 'm2', name: 'Legacy A' },
    ]
    const buckets = groupLegacyItemsByConnection(
      items,
      (i) => i.id,
      (i) => i.modelId,
      () => undefined,
    )
    expect(buckets).toHaveLength(2)
    expect(buckets[0].groupKey).toBe('legacy_1')
    expect(buckets[1].groupKey).toBe('legacy_2')
  })
})
