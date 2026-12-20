import { ref, watch, computed, reactive, type Ref } from 'vue'

import { useToast } from '../ui/useToast'
import { useI18n } from 'vue-i18n'

import { v4 as uuidv4 } from 'uuid'
import {
  HISTORY_ERROR_CODES,
  RecordNotFoundError,
  type IHistoryManager,
  type PromptRecordChain,
  type PromptRecord
} from '@prompt-optimizer/core'
import type { AppServices } from '../../types/services'

type PromptChain = PromptRecordChain

interface HistorySelectionContext {
  record: PromptRecord
  chainId: string
  rootPrompt: string
}

/**
 * 提示词历史管理Hook
 * @param services 服务实例引用
 * @param prompt 提示词
 * @param optimizedPrompt 优化后的提示词
 * @param currentChainId 当前链ID
 * @param currentVersions 当前版本列表
 * @param currentVersionId 当前版本ID
 * @returns 提示词历史管理接口
 */
export function usePromptHistory(
  services: Ref<AppServices | null>,
  prompt: Ref<string>,
  optimizedPrompt: Ref<string>,
  currentChainId: Ref<string>,
  currentVersions: Ref<PromptChain['versions']>,
  currentVersionId: Ref<string>
) {
  const toast = useToast()
  const { t } = useI18n()
  
  // 历史记录管理器引用
  const historyManager = computed(() => services.value?.historyManager)

  const isRecordNotFoundError = (error: unknown): boolean => {
    if (error instanceof RecordNotFoundError) return true
    if (!error || typeof error !== 'object') return false
    const recordError = error as { name?: unknown; code?: unknown; message?: unknown }
    return (
      recordError.name === 'RecordNotFoundError' ||
      recordError.code === HISTORY_ERROR_CODES.RECORD_NOT_FOUND ||
      (typeof recordError.message === 'string' &&
        recordError.message.includes(`[${HISTORY_ERROR_CODES.RECORD_NOT_FOUND}]`))
    )
  }

  // 记录由内部命令显式写入的选中态快照；仅当 watch 回调看到的仍是同一快照时才跳过冗余刷新，
  // 若期间被其他并发逻辑改写为新值，watch 会照常刷新，避免 queueMicrotask 布尔开关竞态。
  let suppressedSelection: { chainId: string; versions: PromptChain['versions'] } | null = null
  const setSelectionWithoutRefresh = (
    nextChainId: string,
    nextVersions: PromptChain['versions'],
    nextVersionId: string
  ) => {
    currentChainId.value = nextChainId
    currentVersions.value = nextVersions
    currentVersionId.value = nextVersionId
    // 在赋值后记录 ref 实际持有的值（含 Vue 对数组包装后的响应式 Proxy 引用）
    suppressedSelection = {
      chainId: currentChainId.value,
      versions: currentVersions.value,
    }
  }

  const clearSelectionWithoutRefresh = () => {
    prompt.value = ''
    optimizedPrompt.value = ''
    setSelectionWithoutRefresh('', [], '')
  }

  // 创建一个 reactive 状态对象
  const state = reactive({
    history: [] as PromptChain[],
    showHistory: false,
    
    handleSelectHistory: async (context: HistorySelectionContext) => {
      try {
        const { record, chainId, rootPrompt } = context

        // 设置工作区内容
        prompt.value = rootPrompt
        optimizedPrompt.value = record.optimizedPrompt

        // 加载现有链（而不是创建新链）- 这是修复迭代断层问题的关键
        const existingChain = await historyManager.value!.getChain(chainId)

        // 恢复完整的链状态，保持版本历史连贯性
        setSelectionWithoutRefresh(existingChain.chainId, existingChain.versions, record.id)

        await refreshHistory()
        state.showHistory = false

        toast.success(t('toast.success.historyLoaded'))
      } catch (error) {
        console.error('[History] Failed to load history:', error)
        toast.error(t('toast.error.loadHistoryFailed'))
      }
    },

    handleClearHistory: async () => {
    try {
      await historyManager.value!.clearHistory()
      
      // 清空当前显示的内容
      clearSelectionWithoutRefresh()
      
      // 立即更新历史记录，确保UI能够反映最新状态
      state.history.splice(0, state.history.length)
      toast.success(t('toast.success.historyClear'))
    } catch (error) {
      console.error(t('toast.error.clearHistoryFailed'), error)
      toast.error(t('toast.error.clearHistoryFailed'))
    }
    },

    handleDeleteChain: async (chainId: string) => {
    try {
      // 一次删除整条链，避免中途失败后留下缺少根记录的版本，也避免删除前的冗余全量查询。
      await historyManager.value!.deleteChain(chainId)

      // 如果当前正在查看的是被删除的链，则清空当前显示
      if (currentChainId.value === chainId) {
        clearSelectionWithoutRefresh()
      }

      // 立即更新历史记录，确保UI能够反映最新状态
      await refreshHistory()
      toast.success(t('toast.success.historyChainDeleted'))
    } catch (error) {
      if (isRecordNotFoundError(error)) {
        // 若该链已在外部被删但 UI 抽屉或当前选中态仍残留幽灵条目，直接本地清理，不触发多余读取或错误提示。
        const staleIndex = state.history.findIndex((c) => c.chainId === chainId)
        if (staleIndex !== -1) {
          state.history.splice(staleIndex, 1)
        }
        if (currentChainId.value === chainId) {
          clearSelectionWithoutRefresh()
        }
        return
      }
      console.error(t('toast.error.historyChainDeleteFailed'), error)
      toast.error(t('toast.error.historyChainDeleteFailed'))
    }
    },

    initHistory: async () => {
    try {
      await refreshHistory()
    } catch (error) {
      console.error(t('toast.error.loadHistoryFailed'), error)
      toast.error(t('toast.error.loadHistoryFailed'))
    }
  }
  })

  // 添加一个刷新历史记录的函数
  const refreshHistory = async () => {
    const chains = await historyManager.value!.getAllChains()
    state.history.splice(0, state.history.length, ...chains)
  }

  // Watch history display state
  watch(() => state.showHistory, async (newVal) => {
    if (newVal) {
      await refreshHistory()
    }
  })

  // Watch version and chain changes, update history
  watch([currentVersions, currentChainId], async () => {
    if (
      suppressedSelection &&
      currentChainId.value === suppressedSelection.chainId &&
      currentVersions.value === suppressedSelection.versions
    ) {
      suppressedSelection = null
      return
    }
    suppressedSelection = null
    await refreshHistory()
  })

  // 监听服务实例变化，初始化历史记录
  watch(services, async () => {
    if (services.value?.historyManager) {
      await refreshHistory()
    }
  }, { immediate: true })

  return state
} 
