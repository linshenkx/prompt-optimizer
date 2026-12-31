import {
  MAX_STORED_VIDEO_REFERENCES,
  type IImageStorageService,
  type VideoCapabilityMode,
  type VideoImageRef,
  type VideoReferenceRole,
} from '@prompt-optimizer/core'
import { getPiniaServices } from '../plugins/pinia'
import { useVideoCreateSession } from '../stores/session/useVideoCreateSession'
import {
  pauseImageStorageGc,
  queueImageStorageMaintenance,
} from '../stores/session/imageStorageMaintenance'
import { persistImagePayloadAsAssetId } from './image-asset-storage'
import type { FavoriteReproducibilityExample } from './favorite-reproducibility'

type StoredVideoInputDescriptor = {
  assetId: string
  name: string
  role: VideoReferenceRole
}

const isVideoCapabilityMode = (value: unknown): value is VideoCapabilityMode =>
  value === 'text2video' || value === 'frames' || value === 'references'

const isVideoReferenceRole = (value: unknown): value is VideoReferenceRole =>
  value === 'first_frame' || value === 'last_frame' || value === 'reference_image'

const readVideoInputDescriptors = (
  example: FavoriteReproducibilityExample,
): StoredVideoInputDescriptor[] => {
  const raw = example.metadata?.videoInputImages
  if (Array.isArray(raw)) {
    const parsed: StoredVideoInputDescriptor[] = []
    for (const item of raw) {
      if (!item || typeof item !== 'object') continue
      const record = item as Record<string, unknown>
      const assetId = typeof record.assetId === 'string' ? record.assetId.trim() : ''
      const role = isVideoReferenceRole(record.role) ? record.role : 'reference_image'
      const name = typeof record.name === 'string' && record.name.trim()
        ? record.name.trim()
        : `${role}.png`
      if (assetId) parsed.push({ assetId, name, role })
    }
    if (parsed.length > 0) return parsed
  }

  return example.inputImageAssetIds.map((assetId, index) => ({
    assetId,
    name: `reference-${index + 1}.png`,
    role: 'reference_image' as const,
  }))
}

export async function applyVideoFavoriteToSession(options: {
  brief: string
  prompt: string
  selectedExample: FavoriteReproducibilityExample | null
  favoriteStorage?: IImageStorageService | null
}): Promise<{ saved: boolean; restoredImages: number; missingImages: number }> {
  const store = useVideoCreateSession()
  const services = getPiniaServices()
  const workspaceStorage = services?.imageStorageService || null
  const readers = [options.favoriteStorage, workspaceStorage]
    .filter((item): item is IImageStorageService => Boolean(item))
    .filter((item, index, arr) => arr.indexOf(item) === index)

  store.applyPrompt(options.brief, options.prompt)

  let restoredImages = 0
  let missingImages = 0
  const release = pauseImageStorageGc()
  try {
    const example = options.selectedExample
    if (example) {
      const descriptors = readVideoInputDescriptors(example)
      const resolvedRefs: VideoImageRef[] = []

      await queueImageStorageMaintenance(async () => {
        for (const descriptor of descriptors) {
          let imageData = null
          for (const storage of readers) {
            try {
              const found = await storage.getImage(descriptor.assetId)
              if (found?.data) {
                imageData = found
                break
              }
            } catch {
              // Try next storage candidate.
            }
          }
          if (!imageData?.data) {
            missingImages += 1
            continue
          }

          let workspaceAssetId = descriptor.assetId
          if (workspaceStorage) {
            const existsInWorkspace = typeof workspaceStorage.getMetadata === 'function'
              ? await workspaceStorage.getMetadata(descriptor.assetId)
              : null
            if (!existsInWorkspace) {
              const copied = await persistImagePayloadAsAssetId({
                payload: { b64: imageData.data, mimeType: imageData.metadata.mimeType || 'image/png' },
                storageService: workspaceStorage,
                sourceType: imageData.metadata.source || 'uploaded',
              })
              if (copied) workspaceAssetId = copied
            }
          }

          resolvedRefs.push({
            _type: 'image-ref',
            id: workspaceAssetId,
            name: descriptor.name,
            role: descriptor.role,
          })
        }
      })

      const references = resolvedRefs
        .filter((item) => item.role === 'reference_image')
        .slice(0, MAX_STORED_VIDEO_REFERENCES)
      const firstFrame = resolvedRefs.find((item) => item.role === 'first_frame')
      const lastFrame = firstFrame ? resolvedRefs.find((item) => item.role === 'last_frame') : undefined
      const normalized = [
        ...(firstFrame ? [firstFrame] : []),
        ...(lastFrame ? [lastFrame] : []),
        ...references,
      ]
      store.state.images = normalized
      restoredImages = normalized.length

      const rawMode = example.metadata?.capabilityMode
      if (isVideoCapabilityMode(rawMode)) {
        store.state.capabilityMode = rawMode
      } else if (firstFrame) {
        store.state.capabilityMode = 'frames'
      } else if (references.length > 0) {
        store.state.capabilityMode = 'references'
      }
    }

    const saved = await store.saveSession()
    return { saved, restoredImages, missingImages }
  } finally {
    release()
  }
}
