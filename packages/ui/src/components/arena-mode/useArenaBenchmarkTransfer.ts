import { ref } from 'vue'
import type { ImageInputRef } from '@prompt-optimizer/core'
import {
  dataUrlToImageInputRef,
  looksLikeArenaBenchmarkPng,
  readArenaBenchmarkFromPng,
} from '../../utils/arena-export-shared'

export interface ArenaBenchmarkImportHandlers {
  replaceInput: (prompt: string, images?: ImageInputRef[]) => Promise<boolean>
  onSuccess: () => void
  onError: (messageKeyOrText: string) => void
  onFallbackImages?: (files: File[]) => Promise<void>
}

export function useArenaBenchmarkTransfer(handlers: ArenaBenchmarkImportHandlers) {
  const importing = ref(false)
  const dragOver = ref(false)
  let dragDepth = 0

  const importPngFile = async (file: File): Promise<boolean> => {
    importing.value = true
    try {
      const buffer = await file.arrayBuffer()
      const payload = readArenaBenchmarkFromPng(buffer)
      const images: ImageInputRef[] = payload.images
        .map((item) => dataUrlToImageInputRef(item.dataUrl))
        .filter((item): item is ImageInputRef => Boolean(item))
      const saved = await handlers.replaceInput(payload.prompt, images)
      if (saved) handlers.onSuccess()
      return saved
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      handlers.onError(message.startsWith('arena.') ? message : 'arena.import.failed')
      return false
    } finally {
      importing.value = false
    }
  }

  const handleDragEnter = (event: DragEvent) => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    dragDepth += 1
    dragOver.value = true
  }

  const handleDragOver = (event: DragEvent) => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    dragOver.value = true
  }

  const handleDragLeave = (event: DragEvent) => {
    if (!event.dataTransfer?.types.includes('Files')) return
    event.preventDefault()
    dragDepth = Math.max(0, dragDepth - 1)
    if (dragDepth === 0) dragOver.value = false
  }

  const handleDrop = async (event: DragEvent) => {
    event.preventDefault()
    dragDepth = 0
    dragOver.value = false
    const files = Array.from(event.dataTransfer?.files || [])
    if (files.length === 0) return

    const isSinglePng =
      files.length === 1 &&
      (files[0].type === 'image/png' || files[0].name.toLowerCase().endsWith('.png'))
    if (isSinglePng) {
      const bytes = new Uint8Array(await files[0].arrayBuffer())
      if (looksLikeArenaBenchmarkPng(files[0].name, bytes)) {
        await importPngFile(files[0])
        return
      }
    }

    if (handlers.onFallbackImages) {
      const imageFiles = files.filter((file) => file.type.startsWith('image/'))
      if (imageFiles.length > 0) await handlers.onFallbackImages(imageFiles)
    }
  }

  return {
    importing,
    dragOver,
    importPngFile,
    handleDragEnter,
    handleDragOver,
    handleDragLeave,
    handleDrop,
  }
}
