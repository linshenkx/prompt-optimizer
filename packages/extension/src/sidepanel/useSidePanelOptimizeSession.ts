import { computed, type Ref } from 'vue'
import {
  broadcastCrossWindowSync,
  useBasicSystemSession,
  useBasicUserSession,
  useImageText2ImageSession,
  useVideoCreateSession,
  type AppServices,
} from '@prompt-optimizer/ui'
import {
  SIDEPANEL_MODE_TO_SESSION_KEY,
  type SidePanelOptimizeMode,
  type SidePanelSessionKey,
} from './types'

const getHistoryRecordType = (mode: SidePanelOptimizeMode) => {
  if (mode === 'system') return 'optimize' as const
  if (mode === 'text2image') return 'text2imageOptimize' as const
  if (mode === 'video') return 'videoOptimize' as const
  return 'userOptimize' as const
}

const buildHistoryMetadata = (mode: SidePanelOptimizeMode) => {
  if (mode === 'text2image') {
    return { optimizationMode: 'user' as const, functionMode: 'image', imageSubMode: 'text2image' }
  }
  if (mode === 'video') {
    return { optimizationMode: 'user' as const, functionMode: 'video' }
  }
  return { optimizationMode: mode === 'system' ? ('system' as const) : ('user' as const), functionMode: 'basic' }
}

const createRecordId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `sp-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`

export function useSidePanelOptimizeSession(
  mode: Ref<SidePanelOptimizeMode>,
  services: Ref<AppServices>,
) {
  const basicUserSession = useBasicUserSession()
  const basicSystemSession = useBasicSystemSession()
  const imageText2ImageSession = useImageText2ImageSession()
  const videoCreateSession = useVideoCreateSession()

  let saveTimer: ReturnType<typeof setTimeout> | null = null

  const activeSessionKey = computed<SidePanelSessionKey>(() => SIDEPANEL_MODE_TO_SESSION_KEY[mode.value])

  const saveByMode = (targetMode: SidePanelOptimizeMode): Promise<boolean> => {
    if (targetMode === 'system') return basicSystemSession.saveSession()
    if (targetMode === 'text2image') return imageText2ImageSession.saveSession()
    if (targetMode === 'video') return videoCreateSession.saveSession()
    return basicUserSession.saveSession()
  }

  const persistActiveSession = async (targetMode: SidePanelOptimizeMode = mode.value) => {
    if (saveTimer) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
    const key = SIDEPANEL_MODE_TO_SESSION_KEY[targetMode]
    const saved = await saveByMode(targetMode).catch(() => false)
    if (saved) {
      broadcastCrossWindowSync({ type: 'session-saved', key })
    }
  }

  const scheduleSessionSave = () => {
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      void persistActiveSession()
    }, 500)
  }

  const cancelScheduledSave = () => {
    if (saveTimer) {
      clearTimeout(saveTimer)
      saveTimer = null
    }
  }

  const promptText = computed<string>({
    get: () => {
      if (mode.value === 'system') return basicSystemSession.prompt || ''
      if (mode.value === 'text2image') return imageText2ImageSession.originalPrompt || ''
      if (mode.value === 'video') return videoCreateSession.state.originalPrompt || ''
      return basicUserSession.prompt || ''
    },
    set: (value) => {
      const next = value || ''
      if (mode.value === 'system') basicSystemSession.updatePrompt(next)
      else if (mode.value === 'text2image') imageText2ImageSession.updatePrompt(next)
      else if (mode.value === 'video') videoCreateSession.state.originalPrompt = next
      else basicUserSession.updatePrompt(next)
      scheduleSessionSave()
    },
  })

  const optimizedText = computed<string>({
    get: () => {
      if (mode.value === 'system') return basicSystemSession.optimizedPrompt || ''
      if (mode.value === 'text2image') return imageText2ImageSession.optimizedPrompt || ''
      if (mode.value === 'video') return videoCreateSession.state.optimizedPrompt || ''
      return basicUserSession.optimizedPrompt || ''
    },
    set: (value) => {
      const next = value || ''
      if (mode.value === 'system') {
        basicSystemSession.updateOptimizedResult({
          optimizedPrompt: next,
          reasoning: basicSystemSession.reasoning || '',
          chainId: basicSystemSession.chainId || '',
          versionId: basicSystemSession.versionId || '',
        })
      } else if (mode.value === 'text2image') {
        imageText2ImageSession.updateOptimizedResult({
          optimizedPrompt: next,
          reasoning: imageText2ImageSession.reasoning || '',
          chainId: imageText2ImageSession.chainId || '',
          versionId: imageText2ImageSession.versionId || '',
        })
      } else if (mode.value === 'video') {
        videoCreateSession.state.optimizedPrompt = next
        videoCreateSession.state.lastGeneratedPrompt = next
      } else {
        basicUserSession.updateOptimizedResult({
          optimizedPrompt: next,
          reasoning: basicUserSession.reasoning || '',
          chainId: basicUserSession.chainId || '',
          versionId: basicUserSession.versionId || '',
        })
      }
    },
  })

  const selectedModelKey = computed<string>({
    get: () => {
      if (mode.value === 'system') return basicSystemSession.selectedOptimizeModelKey || ''
      if (mode.value === 'text2image') return imageText2ImageSession.selectedTextModelKey || ''
      if (mode.value === 'video') return videoCreateSession.state.selectedTextModelKey || ''
      return basicUserSession.selectedOptimizeModelKey || ''
    },
    set: (value) => {
      const next = value || ''
      if (mode.value === 'system') basicSystemSession.updateOptimizeModel(next)
      else if (mode.value === 'text2image') imageText2ImageSession.updateTextModel(next)
      else if (mode.value === 'video') videoCreateSession.state.selectedTextModelKey = next
      else basicUserSession.updateOptimizeModel(next)
      scheduleSessionSave()
    },
  })

  const selectedTemplateId = computed<string | null>({
    get: () => {
      if (mode.value === 'system') return basicSystemSession.selectedTemplateId || null
      if (mode.value === 'text2image') return imageText2ImageSession.selectedTemplateId || null
      if (mode.value === 'video') return videoCreateSession.state.selectedTemplateId || null
      return basicUserSession.selectedTemplateId || null
    },
    set: (value) => {
      const next = value || null
      if (mode.value === 'system') basicSystemSession.updateTemplate(next)
      else if (mode.value === 'text2image') imageText2ImageSession.updateTemplate(next)
      else if (mode.value === 'video') videoCreateSession.updateTemplate(next)
      else basicUserSession.updateTemplate(next)
      scheduleSessionSave()
    },
  })

  const selectedIterateTemplateId = computed<string>(() => {
    if (mode.value === 'system') return basicSystemSession.selectedIterateTemplateId || ''
    if (mode.value === 'text2image') return imageText2ImageSession.selectedIterateTemplateId || ''
    if (mode.value === 'video') return videoCreateSession.state.selectedIterateTemplateId || ''
    return basicUserSession.selectedIterateTemplateId || ''
  })

  const getChainIds = (targetMode: SidePanelOptimizeMode) => {
    if (targetMode === 'system') {
      return { chainId: basicSystemSession.chainId || '', versionId: basicSystemSession.versionId || '' }
    }
    if (targetMode === 'text2image') {
      return { chainId: imageText2ImageSession.chainId || '', versionId: imageText2ImageSession.versionId || '' }
    }
    if (targetMode === 'video') {
      return {
        chainId: videoCreateSession.state.currentChainId || '',
        versionId: videoCreateSession.state.currentVersionId || '',
      }
    }
    return { chainId: basicUserSession.chainId || '', versionId: basicUserSession.versionId || '' }
  }

  const bindChain = (targetMode: SidePanelOptimizeMode, text: string, chainId: string, versionId: string) => {
    if (targetMode === 'system') {
      basicSystemSession.updateOptimizedResult({
        optimizedPrompt: text,
        reasoning: basicSystemSession.reasoning || '',
        chainId,
        versionId,
      })
    } else if (targetMode === 'text2image') {
      imageText2ImageSession.updateOptimizedResult({
        optimizedPrompt: text,
        reasoning: imageText2ImageSession.reasoning || '',
        chainId,
        versionId,
      })
    } else if (targetMode === 'video') {
      videoCreateSession.state.optimizedPrompt = text
      videoCreateSession.state.lastGeneratedPrompt = text
      videoCreateSession.state.currentChainId = chainId || null
      videoCreateSession.state.currentVersionId = versionId || null
    } else {
      basicUserSession.updateOptimizedResult({
        optimizedPrompt: text,
        reasoning: basicUserSession.reasoning || '',
        chainId,
        versionId,
      })
    }
  }

  const persistHistoryRecord = async (params: {
    mode: SidePanelOptimizeMode
    originalPrompt: string
    optimizedPrompt: string
    modelKey: string
    templateId: string
    iterationNote?: string
  }) => {
    const historyManager = services.value.historyManager
    if (!historyManager || !params.optimizedPrompt.trim()) return
    try {
      const model = await services.value.modelManager.getModel(params.modelKey).catch(() => null)
      const { chainId, versionId } = getChainIds(params.mode)
      const chain = params.iterationNote && chainId
        ? await historyManager.addIteration({
            chainId,
            previousId: versionId || undefined,
            originalPrompt: params.originalPrompt,
            optimizedPrompt: params.optimizedPrompt,
            modelKey: params.modelKey,
            templateId: params.templateId,
            iterationNote: params.iterationNote,
            metadata: buildHistoryMetadata(params.mode),
          })
        : await historyManager.createNewChain({
            id: createRecordId(),
            originalPrompt: params.originalPrompt,
            optimizedPrompt: params.optimizedPrompt,
            type: getHistoryRecordType(params.mode),
            modelKey: params.modelKey,
            modelName: model?.name,
            templateId: params.templateId,
            timestamp: Date.now(),
            metadata: buildHistoryMetadata(params.mode),
          })
      bindChain(params.mode, params.optimizedPrompt, chain.chainId, chain.currentRecord.id)
      broadcastCrossWindowSync({ type: 'history-updated' })
    } catch (error) {
      console.warn('[SidePanelOptimizeSession] Failed to persist history record:', error)
    }
  }

  return {
    activeSessionKey,
    promptText,
    optimizedText,
    selectedModelKey,
    selectedTemplateId,
    selectedIterateTemplateId,
    persistActiveSession,
    persistHistoryRecord,
    cancelScheduledSave,
  }
}
