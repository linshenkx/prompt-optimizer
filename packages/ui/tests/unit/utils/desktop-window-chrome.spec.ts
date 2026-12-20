import { afterEach, describe, expect, it, vi } from 'vitest'
import { initDesktopWindowChrome } from '../../../src/utils/desktop-window-chrome'

describe('initDesktopWindowChrome', () => {
  const originalElectronAPI = window.electronAPI

  afterEach(() => {
    window.electronAPI = originalElectronAPI
    delete document.documentElement.dataset.desktopTitlebar
    delete document.documentElement.dataset.desktopPlatform
    delete document.documentElement.dataset.desktopFullscreen
  })

  it('does nothing outside desktop integrated titlebar mode', () => {
    document.documentElement.dataset.desktopTitlebar = 'integrated'
    window.electronAPI = undefined

    const cleanup = initDesktopWindowChrome()

    expect(document.documentElement.dataset.desktopTitlebar).toBeUndefined()
    expect(document.documentElement.dataset.desktopPlatform).toBeUndefined()
    expect(document.documentElement.dataset.desktopFullscreen).toBeUndefined()
    cleanup()
  })

  it('sets dataset attributes and reacts to fullscreen IPC updates', () => {
    let fullscreenListener: ((isFullscreen: boolean) => void) | undefined
    const unsubscribe = vi.fn()

    window.electronAPI = {
      windowChrome: {
        integratedTitleBar: true,
        platform: 'win32',
        overlayHeight: 55,
        onFullscreenChange: vi.fn((handler) => {
          fullscreenListener = handler
          return unsubscribe
        }),
      },
    } as unknown as Window['electronAPI']

    const cleanup = initDesktopWindowChrome()

    expect(document.documentElement.dataset.desktopTitlebar).toBe('integrated')
    expect(document.documentElement.dataset.desktopPlatform).toBe('win32')
    expect(document.documentElement.dataset.desktopFullscreen).toBeUndefined()

    fullscreenListener?.(true)
    expect(document.documentElement.dataset.desktopFullscreen).toBe('true')

    fullscreenListener?.(false)
    expect(document.documentElement.dataset.desktopFullscreen).toBeUndefined()

    // Simulate DOM element fullscreen enter & exit (e.g. video/image preview) without window IPC
    const originalFullscreenDesc = Object.getOwnPropertyDescriptor(document, 'fullscreenElement')
    try {
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: document.body })
      document.dispatchEvent(new Event('fullscreenchange'))
      expect(document.documentElement.dataset.desktopFullscreen).toBe('true')

      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
      document.dispatchEvent(new Event('fullscreenchange'))
      expect(document.documentElement.dataset.desktopFullscreen).toBeUndefined()

      // Window fullscreen stays active when DOM fullscreen exits
      fullscreenListener?.(true)
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: document.body })
      document.dispatchEvent(new Event('fullscreenchange'))
      Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null })
      document.dispatchEvent(new Event('fullscreenchange'))
      expect(document.documentElement.dataset.desktopFullscreen).toBe('true')

      fullscreenListener?.(false)
      expect(document.documentElement.dataset.desktopFullscreen).toBeUndefined()
    } finally {
      if (originalFullscreenDesc) {
        Object.defineProperty(document, 'fullscreenElement', originalFullscreenDesc)
      } else {
        delete (document as { fullscreenElement?: unknown }).fullscreenElement
      }
    }

    cleanup()
    expect(unsubscribe).toHaveBeenCalledTimes(1)
  })
})
