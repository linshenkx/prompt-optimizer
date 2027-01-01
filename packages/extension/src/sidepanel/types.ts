export type SidePanelOptimizeMode = 'user' | 'system' | 'text2image' | 'video'

export type SidePanelSessionKey =
  | 'basic-user'
  | 'basic-system'
  | 'image-text2image'
  | 'video-create'

export const SIDEPANEL_MODE_TO_SESSION_KEY: Record<SidePanelOptimizeMode, SidePanelSessionKey> = {
  user: 'basic-user',
  system: 'basic-system',
  text2image: 'image-text2image',
  video: 'video-create',
}

export const SIDEPANEL_MODE_TO_FULL_TAB_PATH: Record<SidePanelOptimizeMode, string> = {
  user: '/basic/user',
  system: '/basic/system',
  text2image: '/image/text2image',
  video: '/video/create',
}

export const isSidePanelSessionKey = (key: string): key is SidePanelSessionKey =>
  key === 'basic-user' ||
  key === 'basic-system' ||
  key === 'image-text2image' ||
  key === 'video-create'
