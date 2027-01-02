import { isValidVariableName } from '../../types/variable'
import { scanVariableNames } from '../../utils/prompt-variables'

const PREDEFINED_RUNTIME_VARIABLE_NAMES = new Set([
  'originalPrompt',
  'lastOptimizedPrompt',
  'currentPrompt',
  'userQuestion',
])

export interface ColumnOverrideEntry {
  name: string
  value: string
}

export function sanitizeVariableOverrides(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const name = key.trim()
    if (!isValidVariableName(name) || PREDEFINED_RUNTIME_VARIABLE_NAMES.has(name)) continue
    if (typeof value !== 'string') continue
    if (value.trim() === '') continue
    out[name] = value
  }
  return Object.keys(out).length > 0 ? out : undefined
}

export function areVariableOverridesEqual(
  a?: Record<string, string>,
  b?: Record<string, string>,
): boolean {
  const left = sanitizeVariableOverrides(a) ?? {}
  const right = sanitizeVariableOverrides(b) ?? {}
  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  if (leftKeys.length !== rightKeys.length) return false
  return leftKeys.every((key) => Object.prototype.hasOwnProperty.call(right, key) && left[key] === right[key])
}

export function extractTemplateVariablesFromPrompts(prompts: readonly string[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const prompt of prompts) {
    for (const name of scanVariableNames(prompt || '')) {
      if (PREDEFINED_RUNTIME_VARIABLE_NAMES.has(name) || seen.has(name)) continue
      seen.add(name)
      out.push(name)
    }
  }
  return out
}

export function mergeColumnVariables(
  sharedVariables: Record<string, string>,
  overrides?: Record<string, string>,
): Record<string, string> {
  const cleanOverrides = sanitizeVariableOverrides(overrides)
  if (!cleanOverrides) return sharedVariables
  return {
    ...sharedVariables,
    ...cleanOverrides,
  }
}

export function getActiveOverrideEntries(
  overrides: Record<string, string> | undefined,
  activeVariableNames: readonly string[],
): ColumnOverrideEntry[] {
  const cleanOverrides = sanitizeVariableOverrides(overrides)
  if (!cleanOverrides || activeVariableNames.length === 0) return []
  const entries: ColumnOverrideEntry[] = []
  for (const name of activeVariableNames) {
    if (Object.prototype.hasOwnProperty.call(cleanOverrides, name)) {
      entries.push({ name, value: cleanOverrides[name] })
    }
  }
  return entries
}

export function setColumnOverrideValue(
  current: Record<string, string> | undefined,
  name: string,
  value: string,
): Record<string, string> | undefined {
  const trimmedName = name.trim()
  if (!isValidVariableName(trimmedName) || PREDEFINED_RUNTIME_VARIABLE_NAMES.has(trimmedName)) {
    return sanitizeVariableOverrides(current)
  }
  const next: Record<string, string> = { ...(sanitizeVariableOverrides(current) ?? {}) }
  if (value.trim() === '') {
    delete next[trimmedName]
  } else {
    next[trimmedName] = value
  }
  return Object.keys(next).length > 0 ? next : undefined
}

export function formatOverrideEntriesSummary(
  entries: readonly ColumnOverrideEntry[],
  maxPreviewLength = 18,
): string {
  if (entries.length === 0) return ''
  const first = entries[0]
  const value = first.value.replace(/\s+/g, ' ').trim()
  const clipped = value.length > maxPreviewLength ? `${value.slice(0, maxPreviewLength)}…` : value
  const head = `${first.name}=${clipped}`
  return entries.length === 1 ? head : `${head} +${entries.length - 1}`
}

export function normalizeTestVariantWithOverrides<
  T extends { id: string; version: string | number; modelKey: string; variableOverrides?: Record<string, string> },
>(prev: T, patch: Partial<Omit<T, 'id'>>): { next: T; changed: boolean } {
  const hasOverridesPatch = Object.prototype.hasOwnProperty.call(patch, 'variableOverrides')
  const rawOverrides = hasOverridesPatch ? patch.variableOverrides : prev.variableOverrides
  const cleanOverrides = sanitizeVariableOverrides(rawOverrides)
  const next: T = { ...prev, ...patch, id: prev.id }
  if (cleanOverrides) next.variableOverrides = cleanOverrides
  else delete next.variableOverrides
  const changed =
    prev.version !== next.version ||
    prev.modelKey !== next.modelKey ||
    !areVariableOverridesEqual(prev.variableOverrides, next.variableOverrides)
  return { next, changed }
}

export function createColumnOverrideBindings<TId extends string>(options: {
  getVariants: () => readonly { id: TId; variableOverrides?: Record<string, string> }[]
  setOverrides: (id: TId, overrides: Record<string, string> | undefined) => void
  getSharedVariables: () => Record<string, string>
  getPromptText: (id: TId) => string
}) {
  const getOverrides = (id: TId) =>
    sanitizeVariableOverrides(options.getVariants().find((v) => v.id === id)?.variableOverrides)
  const getVariableNames = (id: TId) =>
    extractTemplateVariablesFromPrompts([options.getPromptText(id)])
  const getEffectiveVariables = (id: TId) =>
    mergeColumnVariables(options.getSharedVariables(), getOverrides(id))
  const setOverride = (id: TId, name: string, value: string) => {
    options.setOverrides(id, setColumnOverrideValue(getOverrides(id), name, value))
  }
  const resetOverrides = (id: TId) => {
    if (getOverrides(id)) options.setOverrides(id, undefined)
  }
  return { getOverrides, getVariableNames, getEffectiveVariables, setOverride, resetOverrides }
}
