import type { IImageStorageService } from '@prompt-optimizer/core'
import type { FavoriteReproducibilityDraft, FavoriteReproducibilityExample } from './favorite-reproducibility'
import { persistImagePayloadAsAssetId, persistImageSourceAsAssetId } from './image-asset-storage'

const dedupeStrings = (items: string[]) => Array.from(new Set(items.filter(Boolean)))

export const persistFavoriteExampleImages = async (
  draft: FavoriteReproducibilityDraft,
  favoriteStorage: IImageStorageService | null | undefined,
  workspaceStorage: IImageStorageService | null | undefined,
): Promise<FavoriteReproducibilityDraft> => {
  const preferred = favoriteStorage || workspaceStorage
  const fallback = workspaceStorage !== preferred ? workspaceStorage : undefined

  const persistSourcesForFavoriteAssets = async (sources: string[]) => {
    const normalizedSources = dedupeStrings(
      sources.map((item) => String(item || '').trim()).filter(Boolean),
    )
    const assetIds: string[] = []
    const fallbackSources: string[] = []

    for (const source of normalizedSources) {
      if (!preferred) {
        fallbackSources.push(source)
        continue
      }

      try {
        const assetId = await persistImageSourceAsAssetId({
          source,
          storageService: preferred,
          sourceType: 'uploaded',
        })

        if (assetId) {
          assetIds.push(assetId)
        } else {
          fallbackSources.push(source)
        }
      } catch (error) {
        console.warn('[Favorites] Failed to persist example image source:', error)
        fallbackSources.push(source)
      }
    }

    return {
      assetIds: dedupeStrings(assetIds),
      fallbackSources: dedupeStrings(fallbackSources),
    }
  }

  const ensureExampleAssetsInFavoriteStorage = async (ids: string[]): Promise<{
    resolved: string[]
    idMap: Map<string, string>
  }> => {
    const idMap = new Map<string, string>()
    if (!preferred || !fallback || ids.length === 0) return { resolved: ids, idMap }
    if (typeof preferred.getMetadata !== 'function' || typeof fallback.getImage !== 'function') {
      return { resolved: ids, idMap }
    }

    const resolved: string[] = []
    for (const id of dedupeStrings(ids)) {
      try {
        if (await preferred.getMetadata(id)) {
          resolved.push(id)
          idMap.set(id, id)
          continue
        }
        const image = await fallback.getImage(id)
        if (!image) {
          resolved.push(id)
          continue
        }
        const copiedId = await persistImagePayloadAsAssetId({
          payload: { b64: image.data, mimeType: image.metadata.mimeType },
          storageService: preferred,
          sourceType: image.metadata.source,
        })
        const nextId = copiedId || id
        resolved.push(nextId)
        idMap.set(id, nextId)
      } catch (error) {
        console.warn('[Favorites] Failed to copy example image to favorite storage:', id, error)
        resolved.push(id)
      }
    }
    return { resolved, idMap }
  }

  const remapVideoMetadata = (
    metadata: Record<string, unknown> | undefined,
    outputIdMap: Map<string, string>,
    inputIdMap: Map<string, string>,
  ): Record<string, unknown> | undefined => {
    if (!metadata) return undefined
    const next: Record<string, unknown> = { ...metadata }
    if (typeof next.coverAssetId === 'string' && outputIdMap.has(next.coverAssetId)) {
      next.coverAssetId = outputIdMap.get(next.coverAssetId)
    }
    if (Array.isArray(next.videoInputImages)) {
      next.videoInputImages = next.videoInputImages.map((item) => {
        if (!item || typeof item !== 'object') return item
        const record = item as Record<string, unknown>
        const id = typeof record.assetId === 'string' ? record.assetId : ''
        return id && inputIdMap.has(id)
          ? { ...record, assetId: inputIdMap.get(id) }
          : { ...record }
      })
    }
    return next
  }

  const examples: FavoriteReproducibilityExample[] = []

  for (const example of draft.examples) {
    const exampleImages = await persistSourcesForFavoriteAssets(example.images || [])
    const inputImages = await persistSourcesForFavoriteAssets(example.inputImages || [])
    const copiedOutput = await ensureExampleAssetsInFavoriteStorage(example.imageAssetIds || [])
    const copiedInput = await ensureExampleAssetsInFavoriteStorage(example.inputImageAssetIds || [])

    examples.push({
      ...example,
      messages: example.messages?.map((message) => ({ ...message })) || [],
      parameters: { ...example.parameters },
      outputText: example.outputText,
      images: exampleImages.fallbackSources,
      imageAssetIds: dedupeStrings([
        ...copiedOutput.resolved,
        ...exampleImages.assetIds,
      ]),
      inputImages: inputImages.fallbackSources,
      inputImageAssetIds: dedupeStrings([
        ...copiedInput.resolved,
        ...inputImages.assetIds,
      ]),
      metadata: remapVideoMetadata(example.metadata, copiedOutput.idMap, copiedInput.idMap),
    })
  }

  return {
    variables: draft.variables.map((variable) => ({
      ...variable,
      options: [...variable.options],
    })),
    examples,
  }
}
