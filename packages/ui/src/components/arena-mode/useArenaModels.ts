import { computed, type ComputedRef } from 'vue'
import { decodeTextModelSelection, encodeTextModelSelection, type ArenaContestant, type ImageModel, type ImageModelConfig, type TextModelConfig } from '@prompt-optimizer/core'
import { useArenaSession } from '../../stores/session/useArenaSession'
import { getPiniaServices } from '../../plugins/pinia'
import type { ModelSelectOption } from '../../types/select-options'
import { loadImageModelOptions } from '../../composables/model/imageModelCatalog'
import { groupLegacyItemsByConnection, useConnectionGrouping } from '../../composables/model/useConnectionGrouping'
import type { ModelSelectorGroup } from '../../types/model-selector'

interface ArenaModels {
  textOptions: ComputedRef<ModelSelectOption[]>
  selection(c: ArenaContestant): string
  select(c: ArenaContestant, value: string): void
  metadata(c: ArenaContestant): TextModelConfig['modelMeta'] | ImageModel | null
  compatible(c: ArenaContestant, model?: TextModelConfig['modelMeta'] | ImageModel | null): boolean
  imageGroups(catalog: Record<string, ImageModel[]>): ModelSelectorGroup[]
  loadImages(config: ImageModelConfig): Promise<ImageModel[]>
}

/** Presentation and capability rules only. Text discovery belongs to TextModelSelector. */
export function useArenaModels(): ArenaModels {
  const session = useArenaSession()
  const servicesRef = computed(() => getPiniaServices())
  const { resolveMeta: resolveImageMeta } = useConnectionGrouping(
    servicesRef,
    'image',
    () => session.configurations.image.map(c => c.id).join(','),
  )
  const textOptions = computed<ModelSelectOption[]>(() => session.configurations.text.map(raw => ({ value: raw.id, primary: raw.name, secondary: raw.providerMeta.name, raw })))
  const selection = (c: ArenaContestant) => c.configKey && c.modelId ? (c.kind === 'image' ? 'image:' : '') + encodeTextModelSelection(c.configKey, c.modelId) : ''
  const parameterCache = new Map<string, Record<string, unknown>>()
  const select = (c: ArenaContestant, value: string) => {
    parameterCache.set(c.id + ':' + selection(c), c.paramOverrides || {})
    c.kind = value.startsWith('image:') ? 'image' : 'text'
    const decoded = decodeTextModelSelection(c.kind === 'image' ? value.slice(6) : value)
    c.configKey = decoded?.configId || value
    c.modelId = decoded?.modelId || session.configurations.text.find(m => m.id === value)?.modelMeta.id || ''
    c.paramOverrides = parameterCache.get(c.id + ':' + selection(c)) || {}
  }
  const metadata = (c: ArenaContestant): TextModelConfig['modelMeta'] | ImageModel | null => {
    const config = session.resolveConfig(c)
    return config ? 'modelMeta' in config ? config.modelMeta : config.model : null
  }
  const compatible = (c: ArenaContestant, model = metadata(c)) => {
    if (!model) return false
    if (c.kind === 'text') return true
    const caps = (model as ImageModel).capabilities
    return session.state.images.length > 1 ? !!caps.multiImage : session.state.images.length ? caps.image2image : caps.text2image
  }
  const imageGroups = (catalog: Record<string, ImageModel[]>) => {
    const buckets = groupLegacyItemsByConnection(
      session.configurations.image,
      (config) => config.id,
      (config) => config.modelId,
      resolveImageMeta,
    )
    return buckets.map(bucket => {
      const primary = bucket.items[0]
      const mountedByModelId = new Map<string, ImageModelConfig>()
      const available = new Map<string, ImageModel>()
      for (const config of bucket.items) {
        if (!mountedByModelId.has(config.model.id)) mountedByModelId.set(config.model.id, config)
        if (!available.has(config.model.id)) available.set(config.model.id, config.model)
      }
      for (const model of catalog[primary.id] || []) {
        if (!available.has(model.id)) available.set(model.id, model)
      }
      for (const config of bucket.items) {
        for (const c of session.state.contestants.filter(item => item.kind === 'image' && item.configKey === config.id)) {
          const resolved = session.resolveConfig(c)
          if (resolved && 'model' in resolved && !available.has(resolved.model.id)) available.set(resolved.model.id, resolved.model)
        }
      }
      return {
        value: 'image:' + primary.id, label: primary.name, kind: 'image' as const, configurable: true,
        choices: [...available.values()].map(model => {
          const targetConfig = mountedByModelId.get(model.id) ?? primary
          return {
            value: 'image:' + encodeTextModelSelection(targetConfig.id, model.id),
            label: model.name || model.id,
            searchText: model.id,
            disabled: !compatible({ kind: 'image' } as ArenaContestant, model),
          }
        }),
      }
    })
  }
  const loadImages = async (config: ImageModelConfig) => {
    const services = getPiniaServices()
    return services ? loadImageModelOptions(services, config) : []
  }
  return { textOptions, selection, select, metadata, compatible, imageGroups, loadImages }
}
