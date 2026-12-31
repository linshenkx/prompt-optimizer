import { afterEach, describe, expect, it, vi } from 'vitest'
import type { IImageStorageService } from '@prompt-optimizer/core'
import {
  captureAndPersistVideoFrame,
  captureVideoFrame,
  isCorsOrSecurityError,
  LAST_FRAME_OFFSET_SECONDS,
  resolveVideoFrameTimestamp,
} from '../../../src/services/video-frame-capture'

const fetchReferenceVideoFileMock = vi.hoisted(() => vi.fn())
const mediabunnyMock = vi.hoisted(() => ({
  getPrimaryVideoTrack: vi.fn(),
  computeDuration: vi.fn(),
  inputDispose: vi.fn(),
  samplesAtTimestamps: vi.fn(),
}))

vi.mock('../../../src/services/video-prompt-from-reference', () => ({
  fetchReferenceVideoFile: fetchReferenceVideoFileMock,
}))

vi.mock('mediabunny', () => ({
  ALL_FORMATS: [],
  BlobSource: class BlobSource {
    constructor(public file: File) {}
  },
  Input: class Input {
    getPrimaryVideoTrack = mediabunnyMock.getPrimaryVideoTrack
    computeDuration = mediabunnyMock.computeDuration
    dispose = mediabunnyMock.inputDispose
  },
  VideoSampleSink: class VideoSampleSink {
    samplesAtTimestamps = mediabunnyMock.samplesAtTimestamps
  },
}))

describe('video-frame-capture', () => {
  afterEach(() => {
    vi.clearAllMocks()
    vi.unstubAllGlobals()
  })

  it('resolves first, last (duration - 0.1s), and clamped current timestamps', () => {
    expect(resolveVideoFrameTimestamp('first', 10)).toBe(0)
    expect(resolveVideoFrameTimestamp('last', 10)).toBe(Number((10 - LAST_FRAME_OFFSET_SECONDS).toFixed(3)))
    expect(resolveVideoFrameTimestamp('last', 0.05)).toBe(0)
    expect(resolveVideoFrameTimestamp('current', 10, 4.25)).toBe(4.25)
    expect(resolveVideoFrameTimestamp('current', 10, 20)).toBe(9.95)
    expect(resolveVideoFrameTimestamp('current', 10, -2)).toBe(0)
  })

  it('detects CORS and SecurityError causes recursively', () => {
    expect(isCorsOrSecurityError(new Error('video.reverse.urlCorsBlocked'))).toBe(true)
    const secErr = Object.assign(new Error('Canvas tainted'), { name: 'SecurityError' })
    expect(isCorsOrSecurityError(secErr)).toBe(true)
    expect(isCorsOrSecurityError(new Error('wrapped', { cause: secErr }))).toBe(true)
    expect(isCorsOrSecurityError(new Error('video.reverse.noVideoTrack'))).toBe(false)
  })

  it('extracts a frame via fetchReferenceVideoFile + mediabunny and persists it under GC lease', async () => {
    const close = vi.fn()
    const draw = vi.fn()
    const drawCtx = {} as CanvasRenderingContext2D
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => drawCtx),
      toDataURL: vi.fn(() => 'data:image/jpeg;base64,Rk9P'),
    }
    vi.spyOn(document, 'createElement').mockReturnValue(fakeCanvas as unknown as HTMLElement)
    vi.stubGlobal('VideoDecoder', class VideoDecoder {})

    fetchReferenceVideoFileMock.mockResolvedValueOnce(new File([new Uint8Array([1, 2])], 'clip.mp4', { type: 'video/mp4' }))
    mediabunnyMock.getPrimaryVideoTrack.mockResolvedValueOnce({
      computeDuration: vi.fn(async () => 5),
    })
    mediabunnyMock.samplesAtTimestamps.mockImplementationOnce(async function* (timestamps: number[]) {
      expect(timestamps).toEqual([4.9])
      yield {
        displayWidth: 1280,
        displayHeight: 720,
        timestamp: 4.9,
        draw,
        close,
      }
    })

    const storage = {
      getMetadata: vi.fn(async () => null),
      saveImage: vi.fn(async () => undefined),
      getConfig: vi.fn(() => ({ quotaStrategy: 'evict' })),
    } as unknown as IImageStorageService

    const captured = await captureAndPersistVideoFrame('https://cdn.example.invalid/clip.mp4', storage, {
      target: 'last',
    })

    expect(captured.assetId).toMatch(/^img_/)
    expect(captured.b64).toBe('Rk9P')
    expect(captured.mimeType).toBe('image/jpeg')
    expect(captured.timestamp).toBe(4.9)
    expect(captured.duration).toBe(5)
    expect(close).toHaveBeenCalledTimes(1)
    expect(mediabunnyMock.inputDispose).toHaveBeenCalledTimes(1)
    expect(storage.saveImage).toHaveBeenCalledTimes(1)
    captured.release()
  })

  it('normalizes CORS interception to video.reverse.urlCorsBlocked without throwing SecurityError', async () => {
    fetchReferenceVideoFileMock.mockRejectedValueOnce(new Error('video.reverse.urlCorsBlocked'))
    await expect(
      captureVideoFrame('https://cdn.example.invalid/cors.mp4', { target: 'last' }),
    ).rejects.toThrow('video.reverse.urlCorsBlocked')
  })

  it('falls back to video element canvas for current frame when VideoDecoder is unavailable', async () => {
    fetchReferenceVideoFileMock.mockResolvedValueOnce(new File([new Uint8Array([1, 2])], 'clip.mp4', { type: 'video/mp4' }))
    vi.stubGlobal('VideoDecoder', undefined)
    const drawImage = vi.fn()
    const fakeCanvas = {
      width: 0,
      height: 0,
      getContext: vi.fn(() => ({ drawImage })),
      toDataURL: vi.fn(() => 'data:image/jpeg;base64,Q1VS'),
    }
    vi.spyOn(document, 'createElement').mockReturnValue(fakeCanvas as unknown as HTMLElement)
    const videoEl = {
      readyState: 2,
      videoWidth: 640,
      videoHeight: 360,
      duration: 8,
      currentTime: 2.5,
    } as unknown as HTMLVideoElement

    const frame = await captureVideoFrame('https://cdn.example.invalid/clip.mp4', {
      target: 'current',
      videoElement: videoEl,
    })

    expect(drawImage).toHaveBeenCalledWith(videoEl, 0, 0, 640, 360)
    expect(frame.b64).toBe('Q1VS')
    expect(frame.timestamp).toBe(2.5)
  })
})
