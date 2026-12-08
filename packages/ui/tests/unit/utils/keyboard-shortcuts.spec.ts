import { describe, expect, it, vi } from 'vitest'
import {
  formatShortcutTitle,
  getShortcutHint,
  handleSubmitShortcut,
  isComposingKeyEvent,
  isSubmitShortcut,
} from '../../../src/utils/keyboard-shortcuts'

const createKeyEvent = (overrides: Partial<KeyboardEvent> = {}): KeyboardEvent => {
  const event = new KeyboardEvent('keydown', {
    key: overrides.key ?? 'Enter',
    ctrlKey: overrides.ctrlKey ?? false,
    metaKey: overrides.metaKey ?? false,
    altKey: overrides.altKey ?? false,
    shiftKey: overrides.shiftKey ?? false,
    repeat: overrides.repeat ?? false,
    isComposing: overrides.isComposing ?? false,
    cancelable: true,
  })
  if (typeof overrides.keyCode === 'number') {
    Object.defineProperty(event, 'keyCode', { value: overrides.keyCode })
  }
  return event
}

describe('keyboard-shortcuts', () => {
  it('formats platform-appropriate shortcut hints and titles', () => {
    expect(getShortcutHint('submit', true)).toBe('⌘↵')
    expect(getShortcutHint('submit', false)).toBe('Ctrl+Enter')
    expect(formatShortcutTitle('Optimize', 'submit', true)).toBe('Optimize (⌘↵)')
    expect(formatShortcutTitle('Optimize', 'submit', false)).toBe('Optimize (Ctrl+Enter)')
  })

  it('matches Ctrl+Enter and Cmd+Enter while rejecting modifiers, repeats, and IME composing', () => {
    expect(isSubmitShortcut(createKeyEvent({ ctrlKey: true }))).toBe(true)
    expect(isSubmitShortcut(createKeyEvent({ metaKey: true }))).toBe(true)
    expect(isSubmitShortcut(createKeyEvent())).toBe(false)
    expect(isSubmitShortcut(createKeyEvent({ ctrlKey: true, shiftKey: true }))).toBe(false)
    expect(isSubmitShortcut(createKeyEvent({ ctrlKey: true, altKey: true }))).toBe(false)
    expect(isSubmitShortcut(createKeyEvent({ ctrlKey: true, repeat: true }))).toBe(false)
    expect(isSubmitShortcut(createKeyEvent({ ctrlKey: true, isComposing: true }))).toBe(false)
    expect(isComposingKeyEvent(createKeyEvent({ keyCode: 229 }))).toBe(true)
    expect(isSubmitShortcut(createKeyEvent({ ctrlKey: true, keyCode: 229 }))).toBe(false)
  })

  it('invokes handler and prevents default when enabled, and blocks handler when disabled', () => {
    const onSubmit = vi.fn()
    const enabledEvent = createKeyEvent({ ctrlKey: true })
    expect(handleSubmitShortcut(enabledEvent, onSubmit)).toBe(true)
    expect(enabledEvent.defaultPrevented).toBe(true)
    expect(onSubmit).toHaveBeenCalledTimes(1)

    const disabledEvent = createKeyEvent({ metaKey: true })
    expect(handleSubmitShortcut(disabledEvent, onSubmit, { disabled: true })).toBe(false)
    expect(disabledEvent.defaultPrevented).toBe(true)
    expect(onSubmit).toHaveBeenCalledTimes(1)

    const plainEnter = createKeyEvent()
    expect(handleSubmitShortcut(plainEnter, onSubmit)).toBe(false)
    expect(plainEnter.defaultPrevented).toBe(false)
  })
})
