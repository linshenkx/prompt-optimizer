import { getTextModelSelectionConfigId, findTextModelSelection } from '../../utils/text-model-selection'
/**
 * 工作区模型选择逻辑（通用）
 *
 * 功能：
 * - 从 session store 读取/写入 selectedOptimizeModelKey 和 selectedTestModelKey
 * - 刷新文本模型选项列表
 * - 提供 selectedTestModelInfo（用于测试区域显示）
 * - 自动设置默认值（fallback，单一真源：写回 session store）
 * - 竞态保护（避免快速切换/刷新导致的旧请求覆盖新请求）
 *
 * @param services - AppServices 实例
 * @param sessionStore - Session store 实例（ProMultiMessageSession 或 ProVariableSession）
 */
import { computed, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import type { AppServices } from '../../types/services'
import type { ModelSelectOption } from '../../types/select-options'
import { DataTransformer } from '../../utils/data-transformer'
import { getProviderDisplayName, getTextModelConfigDisplayName } from '../../utils/provider-display'

type WorkspaceModelSessionStore = {
  selectedOptimizeModelKey: string
  selectedTestModelKey: string
  updateOptimizeModel: (key: string) => void
  updateTestModel: (key: string) => void
}

export function useWorkspaceModelSelection<T extends WorkspaceModelSessionStore>(
  services: Ref<AppServices | null>,
  sessionStore: T
) {
  const { t } = useI18n()
  const textModelOptions = ref<ModelSelectOption[]>([])
  const modelsLoaded = ref(false)

  // 优化模型（双向绑定）
  const selectedOptimizeModelKey = computed<string>({
    get: () => sessionStore.selectedOptimizeModelKey ?? '',
    set: (value: string) => {
      sessionStore.updateOptimizeModel(value || '')
    }
  })

  // 测试模型（双向绑定）
  const selectedTestModelKey = computed<string>({
    get: () => sessionStore.selectedTestModelKey ?? '',
    set: (value: string) => {
      sessionStore.updateTestModel(value || '')
    }
  })

  // 优化模型信息（派生）
  const selectedOptimizeModelInfo = computed(() => {
    const key = selectedOptimizeModelKey.value
    const option = findTextModelSelection(textModelOptions.value, key)
    return {
      provider: option?.raw ? getProviderDisplayName(option.raw.providerMeta, t, '') : null,
      model: option?.raw?.modelMeta?.name || null
    }
  })

  // 测试模型信息（派生）
  const selectedTestModelInfo = computed(() => {
    const key = selectedTestModelKey.value
    const option = findTextModelSelection(textModelOptions.value, key)
    return {
      provider: option?.raw ? getProviderDisplayName(option.raw.providerMeta, t, '') : null,
      model: option?.raw?.modelMeta?.name || null
    }
  })

  // 刷新模型列表
  let refreshModelToken = 0
  const ensureInitializedIfSupported = async (manager: unknown) => {
    if (!manager || typeof manager !== 'object') return
    const m = manager as { ensureInitialized?: () => Promise<void> }
    if (typeof m.ensureInitialized === 'function') {
      await m.ensureInitialized()
    }
  }

  const refreshTextModels = async () => {
    const token = ++refreshModelToken
    const mgr = services.value?.modelManager
    if (!mgr) {
      textModelOptions.value = []
      return
    }

    try {
      await ensureInitializedIfSupported(mgr)

      const enabledModels = await mgr.getEnabledModels()
      if (token !== refreshModelToken) return

      textModelOptions.value = DataTransformer.modelsToSelectOptions(enabledModels, {
        getProviderName: (model) => getProviderDisplayName(model.providerMeta, t),
        getModelName: (model) => getTextModelConfigDisplayName(model, t)
      })
      modelsLoaded.value = true

      // 自动 fallback：如果当前选中模型不在列表中，使用第一个
      const fallback = textModelOptions.value[0]?.value || ''
      const modelKeys = new Set(textModelOptions.value.map(opt => opt.value))

       // 优化模型
       if (selectedOptimizeModelKey.value && !modelKeys.has(getTextModelSelectionConfigId(selectedOptimizeModelKey.value))) {
        selectedOptimizeModelKey.value = fallback
       }
       // 测试模型
       if (selectedTestModelKey.value && !modelKeys.has(getTextModelSelectionConfigId(selectedTestModelKey.value))) {
        selectedTestModelKey.value = fallback
       }

       // 只在完全没有选中模型时设置默认值
      if (!selectedOptimizeModelKey.value && fallback) {
        selectedOptimizeModelKey.value = fallback
       }
      if (!selectedTestModelKey.value && fallback) {
        selectedTestModelKey.value = fallback
       }

    } catch (error) {
      if (token !== refreshModelToken) return
      console.error('[useWorkspaceModelSelection] refreshTextModels failed:', error instanceof Error ? error.message : String(error), error)
      textModelOptions.value = []
      modelsLoaded.value = true
    }
  }

  // 监听 modelManager 变化：与模板选择对齐（组件 ready 后自动刷新）
  watch(
    () => services.value?.modelManager,
    () => {
      void refreshTextModels()
    },
    { immediate: true }
  )

  return {
    textModelOptions,
    modelsLoaded,
    selectedOptimizeModelKey,
    selectedTestModelKey,
    selectedOptimizeModelInfo,
    selectedTestModelInfo,
    refreshTextModels
  }
}
