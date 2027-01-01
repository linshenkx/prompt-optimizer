import { describe, expect, it } from 'vitest'
import {
  areVariableOverridesEqual,
  createColumnOverrideBindings,
  extractTemplateVariablesFromPrompts,
  formatOverrideEntriesSummary,
  getActiveOverrideEntries,
  mergeColumnVariables,
  normalizeTestVariantWithOverrides,
  sanitizeVariableOverrides,
  setColumnOverrideValue,
} from '../../../src/composables/workspaces/useColumnVariableOverrides'

describe('useColumnVariableOverrides', () => {
  it('scans only real user template variables and ignores Mustache controls and runtime vars', () => {
    const vars = extractTemplateVariablesFromPrompts([
      'Shoot {{product}} in {{scene}} with {{originalPrompt}} and {{#if}}{{>partial}}{{/if}}',
      'Highlight {{product}} and {{material}}',
    ])
    expect(vars).toEqual(['product', 'scene', 'material'])
  })

  it('sanitizes, compares, updates, and formats per-column overrides without mutating shared vars', () => {
    expect(sanitizeVariableOverrides({ product: 'glass bottle', empty: '   ', originalPrompt: 'x' })).toEqual({
      product: 'glass bottle',
    })
    expect(sanitizeVariableOverrides({ empty: '' })).toBeUndefined()
    expect(areVariableOverridesEqual({ product: 'a' }, { product: 'a' })).toBe(true)
    expect(areVariableOverridesEqual({ product: 'a' }, { product: 'b' })).toBe(false)

    const shared = { product: 'ceramic cup', lighting: 'soft daylight' }
    const overridden = setColumnOverrideValue(undefined, 'product', 'frosted perfume bottle')
    expect(overridden).toEqual({ product: 'frosted perfume bottle' })
    expect(mergeColumnVariables(shared, overridden)).toEqual({
      product: 'frosted perfume bottle',
      lighting: 'soft daylight',
    })
    expect(shared.product).toBe('ceramic cup')

    const entries = getActiveOverrideEntries(
      { product: 'frosted perfume bottle', unused: 'ignored' },
      ['product', 'lighting'],
    )
    expect(entries).toEqual([{ name: 'product', value: 'frosted perfume bottle' }])
    expect(formatOverrideEntriesSummary(entries, 10)).toBe('product=frosted pe…')

    expect(setColumnOverrideValue(overridden, 'product', '   ')).toBeUndefined()
  })

  it('keeps legacy variant configs clean and tracks override equality for persistence', () => {
    const legacy = { id: 'a', version: 0, modelKey: 'm1' }
    const unchanged = normalizeTestVariantWithOverrides(legacy, { modelKey: 'm1' })
    expect(unchanged.changed).toBe(false)
    expect(unchanged.next.variableOverrides).toBeUndefined()

    const withOverride = normalizeTestVariantWithOverrides(legacy, {
      variableOverrides: { product: 'watch' },
    })
    expect(withOverride.changed).toBe(true)
    expect(withOverride.next.variableOverrides).toEqual({ product: 'watch' })

    const cleared = normalizeTestVariantWithOverrides(withOverride.next, {
      variableOverrides: {},
    })
    expect(cleared.changed).toBe(true)
    expect('variableOverrides' in cleared.next).toBe(false)
  })

  it('supports independent 4-column recipe overrides ("gacha cards")', () => {
    const variants: Array<{ id: 'a' | 'b' | 'c' | 'd'; variableOverrides?: Record<string, string> }> = [
      { id: 'a' },
      { id: 'b' },
      { id: 'c' },
      { id: 'd' },
    ]
    const shared = { product: 'default mug', backdrop: 'marble table' }
    const bindings = createColumnOverrideBindings({
      getVariants: () => variants,
      setOverrides: (id, overrides) => {
        const target = variants.find((item) => item.id === id)!
        if (overrides) target.variableOverrides = overrides
        else delete target.variableOverrides
      },
      getSharedVariables: () => shared,
      getPromptText: () => 'Studio shot of {{product}} on {{backdrop}}.',
    })

    bindings.setOverride('b', 'product', 'amber serum bottle')
    bindings.setOverride('c', 'product', 'matte headphones')
    bindings.setOverride('d', 'product', 'leather wallet')

    expect(bindings.getEffectiveVariables('a').product).toBe('default mug')
    expect(bindings.getEffectiveVariables('b').product).toBe('amber serum bottle')
    expect(bindings.getEffectiveVariables('c').product).toBe('matte headphones')
    expect(bindings.getEffectiveVariables('d').product).toBe('leather wallet')
    expect(bindings.getEffectiveVariables('b').backdrop).toBe('marble table')
    expect(bindings.getVariableNames('a')).toEqual(['product', 'backdrop'])

    bindings.resetOverrides('c')
    expect(bindings.getOverrides('c')).toBeUndefined()
    expect(bindings.getEffectiveVariables('c').product).toBe('default mug')
  })
})
