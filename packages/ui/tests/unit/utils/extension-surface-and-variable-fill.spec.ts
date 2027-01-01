import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  buildExtensionFullTabUrl,
  consumePendingExtensionAction,
  deriveFavoriteTitleFromSelection,
  EXTENSION_ACTION_TARGET_KEY,
  EXTENSION_PENDING_ACTION_KEY,
  openExtensionFullTab,
  subscribePendingExtensionActions,
} from '../../../src/utils/extension-surface'
import {
  createInitialVariableFillValues,
  extractFavoriteFillVariables,
  renderFavoriteWithVariables,
} from '../../../src/utils/favorite-variable-fill'

const originalChrome = (globalThis as { chrome?: unknown }).chrome

afterEach(() => {
  ;(globalThis as { chrome?: unknown }).chrome = originalChrome
  vi.restoreAllMocks()
})

describe('extension-surface utilities', () => {
  it('derives concise titles from multi-line selected text', () => {
    expect(deriveFavoriteTitleFromSelection('\n   First line title  \nSecond line')).toBe('First line title')
    expect(deriveFavoriteTitleFromSelection('A'.repeat(50), 10)).toBe('AAAAAAAAA…')
    expect(deriveFavoriteTitleFromSelection('   \n  ')).toBe('')
  })

  it('builds full tab extension URLs cleanly', () => {
    ;(globalThis as { chrome?: unknown }).chrome = {
      runtime: {
        getURL: (path: string) => `chrome-extension://testid/${path}`,
      },
    }
    expect(buildExtensionFullTabUrl('/basic/user')).toBe('chrome-extension://testid/index.html#/basic/user')
    expect(buildExtensionFullTabUrl('favorites')).toBe('chrome-extension://testid/index.html#/favorites')
  })

  it('consumes and subscribes pending actions via chrome.storage.session', async () => {
    const remove = vi.fn(async () => {})
    const listeners: Array<(changes: Record<string, { newValue?: unknown }>, area: string) => void> = []
    ;(globalThis as { chrome?: unknown }).chrome = {
      storage: {
        session: {
          get: vi.fn(async () => ({
            [EXTENSION_PENDING_ACTION_KEY]: {
              id: 'act-1',
              type: 'optimize',
              text: 'Refine this prompt',
              createdAt: 123,
            },
          })),
          remove,
        },
        onChanged: {
          addListener: (fn: (changes: Record<string, { newValue?: unknown }>, area: string) => void) => listeners.push(fn),
          removeListener: vi.fn(),
        },
      },
    }

    const action = await consumePendingExtensionAction()
    expect(action).toEqual({
      id: 'act-1',
      type: 'optimize',
      text: 'Refine this prompt',
      createdAt: 123,
    })
    expect(remove).toHaveBeenCalledWith(EXTENSION_PENDING_ACTION_KEY)

    const received: unknown[] = []
    const unsubscribe = subscribePendingExtensionActions((item) => received.push(item))
    listeners[0]?.({ [EXTENSION_ACTION_TARGET_KEY]: { newValue: 'tab' } }, 'local')
    expect(received).toHaveLength(0)

    listeners[0]?.({
      [EXTENSION_PENDING_ACTION_KEY]: {
        newValue: { id: 'act-2', type: 'save-favorite', text: 'Save me', createdAt: 456 },
      },
    }, 'session')
    expect(received).toEqual([{ id: 'act-2', type: 'save-favorite', text: 'Save me', createdAt: 456 }])
    unsubscribe()
  })

  it('opens a full tab and closes side panel when available', async () => {
    const tabsCreate = vi.fn(async () => ({}))
    const sidePanelClose = vi.fn(async () => {})
    document.documentElement.dataset.extensionSurface = 'sidepanel'
    ;(globalThis as { chrome?: unknown }).chrome = {
      runtime: {
        getURL: (path: string) => `chrome-extension://testid/${path}`,
      },
      tabs: { create: tabsCreate },
      windows: { getCurrent: vi.fn(async () => ({ id: 42 })) },
      sidePanel: { close: sidePanelClose },
    }

    const opened = await openExtensionFullTab('/favorites', { closeSidePanel: true })
    expect(opened).toBe(true)
    expect(tabsCreate).toHaveBeenCalledWith({ url: 'chrome-extension://testid/index.html#/favorites' })
    expect(sidePanelClose).toHaveBeenCalledWith({ windowId: 42 })
    delete document.documentElement.dataset.extensionSurface
  })
})

describe('favorite variable quick fill utilities', () => {
  it('merges reproducibility metadata and inline placeholders without duplicates', () => {
    const vars = extractFavoriteFillVariables('Write about {{topic}} in {{tone}} for {{topic}}.', {
      variables: [
        { name: 'tone', defaultValue: 'concise', description: 'Voice', required: true, options: ['concise', 'warm'], source: 'manual' },
      ],
      examples: [],
      variableCount: 1,
      exampleCount: 0,
      hasInputImages: false,
    })

    expect(vars.map((v) => v.name)).toEqual(['tone', 'topic'])
    expect(createInitialVariableFillValues(vars)).toEqual({ tone: 'concise', topic: '' })
  })

  it('replaces filled placeholders and leaves unfilled ones intact', () => {
    const rendered = renderFavoriteWithVariables('Hello {{name}}, style={{ style }}, keep {{missing}}.', {
      name: 'Alice',
      style: 'noir',
      missing: '',
    })
    expect(rendered).toBe('Hello Alice, style=noir, keep {{missing}}.')
  })
})
