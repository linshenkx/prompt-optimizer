import { computed, type ComputedRef } from 'vue'
import {
  decodeTextModelSelection,
  encodeTextModelSelection,
  listVideoModelPresets,
  resolveVideoModelSpec,
  videoWireModel,
  type ArenaContestant,
  type ImageModel,
  type ImageModelConfig,
  type TextModelConfig,
  type VideoModelSpec,
  type VideoModelSummary,
} from '@prompt-optimizer/core'
import { useArenaSession } from '../../stores/session/useArenaSession'
import { isVideoExtension } from '../../stores/session/useVideoCreateSession'
import { isVideoContestantCompatible } from '../../stores/session/useArenaVideoRunner'
import { getPiniaServices } from '../../plugins/pinia'
import type { ModelSelectOption } from '../../types/select-options'
import { loadImageModelOptions } from '../../composables/model/imageModelCatalog'
import { groupLegacyItemsByConnection, useConnectionGrouping } from '../../composables/model/useConnectionGrouping'
import type { ModelSelectorGroup } from '../../types/model-selector'

interface ArenaModels {
  textOptions: ComputedRef<ModelSelectOption[]>
  selection(c: ArenaContestant): string
  select(c: ArenaContestant, value: string): void
  metadata(c: ArenaContestant): TextModelConfig['modelMeta'] | ImageModel | VideoModelSpec | null
  compatible(c: ArenaContestant, model?: TextModelConfig['modelMeta'] | ImageModel | VideoModelSpec | null): boolean
  imageGroups(catalog: Record<string, ImageModel[]>): ModelSelectorGroup[]
  videoGroups(): ModelSelectorGroup[]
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
  const { resolveMeta: resolveVideoMeta } = useConnectionGrouping(
    servicesRef,
    'video',
    () => session.configurations.video.map(c => c.id).join(','),
  )
  const textOptions = computed<ModelSelectOption[]>(() =>
    session.configurations.text.map(raw => ({ value: raw.id, primary: raw.name, secondary: raw.providerMeta.name, raw })),
  )
  const selection = (c: ArenaContestant) => {
    if (!c.configKey || !c.modelId) return ''
    const prefix = c.kind === 'image' ? 'image:' : c.kind === 'video' ? 'video:' : ''
    return prefix + encodeTextModelSelection(c.configKey, c.modelId)
  }
  const parameterCache = new Map<string, Record<string, unknown>>()
  const select = (c: ArenaContestant, value: string) => {
    parameterCache.set(c.id + ':' + selection(c), c.paramOverrides || {})
    if (value.startsWith('image:')) {
      c.kind = 'image'
      const decoded = decodeTextModelSelection(value.slice(6))
      c.configKey = decoded?.configId || value.slice(6)
      c.modelId = decoded?.modelId || ''
    } else if (value.startsWith('video:')) {
      c.kind = 'video'
      const decoded = decodeTextModelSelection(value.slice(6))
      c.configKey = decoded?.configId || value.slice(6)
      c.modelId = decoded?.modelId || ''
    } else {
      c.kind = 'text'
      const decoded = decodeTextModelSelection(value)
      c.configKey = decoded?.configId || value
      c.modelId = decoded?.modelId || session.configurations.text.find(m => m.id === value)?.modelMeta.id || ''
    }
    c.paramOverrides = parameterCache.get(c.id + ':' + selection(c)) || {}
  }
  const metadata = (c: ArenaContestant): TextModelConfig['modelMeta'] | ImageModel | VideoModelSpec | null => {
    const config = session.resolveConfig(c)
    if (!config) return null
    if ('modelMeta' in config) return config.modelMeta
    if ('model' in config) return config.model
    return resolveVideoModelSpec(config.providerId, config.modelId) ?? null
  }
  const compatible = (c: ArenaContestant, model = metadata(c)) => {
    if (!model) return false
    if (c.kind === 'text') return true
    if (c.kind === 'video') {
      if (isVideoExtension()) return false
      return isVideoContestantCompatible(model as VideoModelSpec, session.state.images.length, c.paramOverrides)
    }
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
  const videoGroups = (): ModelSelectorGroup[] => {
    if (isVideoExtension() || session.configurations.video.length === 0) return []
    const buckets = groupLegacyItemsByConnection(
      session.configurations.video,
      (config) => config.id,
      (config) => config.modelId,
      resolveVideoMeta,
    )
    return buckets.map(bucket => {
      const primary = bucket.items[0]
      const mountedByModelId = new Map<string, VideoModelSummary>()
      const available = new Map<string, VideoModelSpec>()
      for (const config of bucket.items) {
        if (!mountedByModelId.has(config.modelId)) mountedByModelId.set(config.modelId, config)
        const spec = resolveVideoModelSpec(config.providerId, config.modelId)
        if (spec && !available.has(spec.id)) available.set(spec.id, spec)
      }
      for (const preset of listVideoModelPresets(primary.providerId, primary.modelId)) {
        if (!available.has(preset.id)) available.set(preset.id, preset)
      }
      return {
        value: 'video:' + primary.id,
        label: primary.name,
        kind: 'video' as const,
        configurable: true,
        choices: [...available.values()].map(spec => {
          const targetConfig = mountedByModelId.get(spec.id) ?? primary
          const wire = targetConfig.customModel ? videoWireModel(targetConfig) : spec.id
          return {
            value: 'video:' + encodeTextModelSelection(targetConfig.id, spec.id),
            label: targetConfig.customModel ? `${spec.name} (${wire})` : spec.name,
            searchText: `${spec.id} ${wire}`,
            disabled: !isVideoContestantCompatible(spec, session.state.images.length),
          }
        }),
      }
    })
  }
  const loadImages = async (config: ImageModelConfig) => {
    const services = getPiniaServices()
    return services ? loadImageModelOptions(services, config) : []
  }
  return { textOptions, selection, select, metadata, compatible, imageGroups, videoGroups, loadImages }
}
