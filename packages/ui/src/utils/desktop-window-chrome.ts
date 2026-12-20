import type { DesktopWindowChromeThemePayload } from '../types/electron'

export function syncDesktopWindowTheme(payload: DesktopWindowChromeThemePayload): void {
  if (typeof window === 'undefined') return
  const setTheme = window.electronAPI?.app?.setTheme
  if (typeof setTheme !== 'function') return

  void setTheme(payload).catch((error) => {
    console.warn('[Theme] Failed to sync desktop window chrome theme:', error)
  })
}

export function initDesktopWindowChrome(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => {}
  }

  const root = document.documentElement
  const chrome = window.electronAPI?.windowChrome

  if (!chrome?.integratedTitleBar) {
    delete root.dataset.desktopTitlebar
    delete root.dataset.desktopPlatform
    delete root.dataset.desktopFullscreen
    return () => {}
  }

  root.dataset.desktopTitlebar = 'integrated'
  root.dataset.desktopPlatform = chrome.platform || 'unknown'

  let windowFullscreen = false
  let domFullscreen = Boolean(document.fullscreenElement)

  const syncFullscreenDataset = () => {
    if (windowFullscreen || domFullscreen) {
      root.dataset.desktopFullscreen = 'true'
    } else {
      delete root.dataset.desktopFullscreen
    }
  }

  syncFullscreenDataset()

  const unsubscribeIpc = chrome.onFullscreenChange?.((isFullscreen) => {
    windowFullscreen = Boolean(isFullscreen)
    syncFullscreenDataset()
  })
  const handleDomFullscreenChange = () => {
    domFullscreen = Boolean(document.fullscreenElement)
    syncFullscreenDataset()
  }
  document.addEventListener('fullscreenchange', handleDomFullscreenChange)

  return () => {
    unsubscribeIpc?.()
    document.removeEventListener('fullscreenchange', handleDomFullscreenChange)
  }
}
