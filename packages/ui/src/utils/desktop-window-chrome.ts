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

  const setFullscreen = (isFullscreen: boolean) => {
    if (isFullscreen) {
      root.dataset.desktopFullscreen = 'true'
    } else {
      delete root.dataset.desktopFullscreen
    }
  }

  setFullscreen(Boolean(document.fullscreenElement))

  const unsubscribeIpc = chrome.onFullscreenChange?.(setFullscreen)
  const handleDomFullscreenChange = () => {
    if (document.fullscreenElement) {
      setFullscreen(true)
    }
  }
  document.addEventListener('fullscreenchange', handleDomFullscreenChange)

  return () => {
    unsubscribeIpc?.()
    document.removeEventListener('fullscreenchange', handleDomFullscreenChange)
  }
}
