import { platform } from './platform'

export interface StudioShortcutDefinition {
  readonly key: string
  readonly macLabel: string
  readonly defaultLabel: string
}

/**
 * Single source of truth for studio keyboard shortcuts.
 * Keeps event matching and button tooltip hints aligned across platforms and editors.
 */
export const STUDIO_SHORTCUTS = {
  submit: {
    key: 'Enter',
    macLabel: '⌘↵',
    defaultLabel: 'Ctrl+Enter',
  },
} as const satisfies Record<string, StudioShortcutDefinition>

export type StudioShortcutId = keyof typeof STUDIO_SHORTCUTS

export function getShortcutHint(id: StudioShortcutId, isMacOverride?: boolean): string {
  const def = STUDIO_SHORTCUTS[id]
  const isMac = typeof isMacOverride === 'boolean' ? isMacOverride : platform.isMac
  return isMac ? def.macLabel : def.defaultLabel
}

export function formatShortcutTitle(
  label: string,
  id: StudioShortcutId,
  isMacOverride?: boolean,
): string {
  const hint = getShortcutHint(id, isMacOverride)
  return label ? `${label} (${hint})` : hint
}

export function isComposingKeyEvent(event: KeyboardEvent): boolean {
  return Boolean(event.isComposing || event.keyCode === 229)
}

export function isSubmitShortcut(event: KeyboardEvent): boolean {
  if (isComposingKeyEvent(event) || event.repeat) return false
  if (event.key !== STUDIO_SHORTCUTS.submit.key) return false
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey
}

export interface SubmitShortcutOptions {
  disabled?: boolean
  stopPropagation?: boolean
}

export function handleSubmitShortcut(
  event: KeyboardEvent,
  onSubmit: () => void,
  options: SubmitShortcutOptions = {},
): boolean {
  if (!isSubmitShortcut(event)) return false
  event.preventDefault()
  if (options.stopPropagation) {
    event.stopPropagation()
  }
  if (options.disabled) return false
  onSubmit()
  return true
}
