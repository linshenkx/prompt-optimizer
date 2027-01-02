import { describe, expect, it, vi } from 'vitest'
import { AbstractAdapterRegistry } from '../../../src/services/adapters/abstract-registry'
import { createArenaContestant, createArenaState, describeRuntimeVideoModel, isArenaState, normalizeArenaState } from '../../../src/services/arena/types'
import { createImageAdapterRegistry } from '../../../src/services/image/adapters/registry'
import { FalImageAdapter } from '../../../src/services/image/adapters/fal'
import { createTextAdapterRegistry } from '../../../src/services/llm/adapters/registry'
import { PreferenceService } from '../../../src/services/preference/service'
import { compileImageModelConfig, compileVideoModelConfig } from '../../../src/services/provider-connection/compiler'
import { getProviderFamilySpec } from '../../../src/services/provider-connection/family-catalog'
import { createConnectionProbeService } from '../../../src/services/provider-connection/probe'
import type { ProviderConnection } from '../../../src/services/provider-connection/types'
import { MemoryStorageProvider } from '../../../src/services/storage/memoryStorageProvider'
import { DASHSCOPE_VIDEO_BASE_URL, DASHSCOPE_WAN22_KF2V, DASHSCOPE_WAN22_T2V } from '../../../src/services/video/adapters/dashscope'
import { FAL_KLING_I2V, FAL_VEO31_T2V, FAL_VIDEO_BASE_URL } from '../../../src/services/video/adapters/fal'
import { GEMINI_OMNI_12_FLASH, GEMINI_VEO_31_FAST, GEMINI_VIDEO_BASE_URL } from '../../../src/services/video/adapters/gemini'
import { SILICONFLOW_VIDEO_BASE_URL, SILICONFLOW_WAN22_I2V, SILICONFLOW_WAN22_T2V } from '../../../src/services/video/adapters/siliconflow'
import { createVideoAdapterRegistry, VideoAdapterRegistry } from '../../../src/services/video/registry'
import { createVideoService } from '../../../src/services/video/service'
import type { VideoReference } from '../../../src/services/video/types'

const pngRef = (role: VideoReference['role']): VideoReference => ({
  role,
  url: 'data:image/png;base64,AAAA',
})

async function setupVideoFixture(providerId: any, modelId: string, baseURL: string) {
  const preferences = new PreferenceService(new MemoryStorageProvider())
  const send = vi.fn<typeof fetch>().mockRejectedValue(new Error('Unexpected mock request'))
  const service = createVideoService(preferences, send)
  const config = {
    id: `cfg-${providerId}`,
    providerId,
    name: `${providerId} test`,
    modelId,
    baseURL,
    apiKey: 'mock-key',
    enabled: true,
  }
  await service.saveConfig(config, null)
  return { service, config, send }
}

describe('Step 0: VideoAdapterRegistry isomorphic abstraction', () => {
  it('extends AbstractAdapterRegistry and registers all 8 video providers', () => {
    const registry = createVideoAdapterRegistry()
    expect(registry).toBeInstanceOf(VideoAdapterRegistry)
    expect(registry).toBeInstanceOf(AbstractAdapterRegistry)
    const ids = registry.getAllProviders().map(p => p.id)
    expect(ids).toEqual(['ark', 'byteplus', 'minimax', 'minimax-intl', 'siliconflow', 'dashscope', 'gemini', 'fal'])
    expect(registry.resolveModelSpec('fal', 'fal-ai/custom-model/text-to-video')).toMatchObject({
      id: 'fal-ai/custom-model/text-to-video',
      providerId: 'fal',
      capabilities: { supportsCancel: true },
    })
    expect(registry.resolveModelSpec('ark', 'non-existent-ark-model')).toBeUndefined()
  })
})

describe('Tier 1: Zero new key third modality & gateway image', () => {
  it('runs SiliconFlow video testConnection, submit (T2V & I2V), and status polling', async () => {
    const { service, config, send } = await setupVideoFixture('siliconflow', SILICONFLOW_WAN22_T2V, SILICONFLOW_VIDEO_BASE_URL)
    send
      .mockResolvedValueOnce(Response.json({ data: [{ id: 'Qwen/Qwen3-8B' }] }))
      .mockResolvedValueOnce(Response.json({ requestId: 'sf-req-1' }))
      .mockResolvedValueOnce(Response.json({ status: 'InQueue' }))
      .mockResolvedValueOnce(Response.json({ status: 'InProgress' }))
      .mockResolvedValueOnce(Response.json({ status: 'Succeed', results: { videos: [{ url: 'https://cdn.sf.test/out.mp4' }] } }))

    await service.testConnection(config.id)
    const id = await service.create({
      configId: config.id, providerId: 'siliconflow', modelId: SILICONFLOW_WAN22_T2V, model: SILICONFLOW_WAN22_T2V,
      prompt: 'Ocean waves at dawn', params: { ratio: '9:16' }, references: [],
    })
    expect(id).toBe('sf-req-1')
    expect(await service.query(id, config.id)).toEqual({ id, status: 'queued' })
    expect(await service.query(id, config.id)).toEqual({ id, status: 'running' })
    expect(await service.query(id, config.id)).toEqual({ id, status: 'succeeded', videoUrl: 'https://cdn.sf.test/out.mp4' })
    expect(JSON.parse(String(send.mock.calls[1][1]?.body))).toMatchObject({
      model: SILICONFLOW_WAN22_T2V,
      image_size: '720x1280',
    })

    // I2V sends image field
    const i2v = await setupVideoFixture('siliconflow', SILICONFLOW_WAN22_I2V, SILICONFLOW_VIDEO_BASE_URL)
    i2v.send.mockResolvedValueOnce(Response.json({ requestId: 'sf-i2v-1' }))
    await i2v.service.create({
      configId: i2v.config.id, providerId: 'siliconflow', modelId: SILICONFLOW_WAN22_I2V, model: SILICONFLOW_WAN22_I2V,
      prompt: 'Animate gently', params: { ratio: '16:9' }, references: [pngRef('first_frame')],
    })
    expect(JSON.parse(String(i2v.send.mock.calls[0][1]?.body))).toMatchObject({
      image: 'data:image/png;base64,AAAA',
      image_size: '1280x720',
    })

    // Dynamic video model discovery via /models?type=video
    const dynSend = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ data: [{ id: 'MiniMaxAI/MiniMax-H3' }] }))
      .mockResolvedValueOnce(Response.json({ data: [] }))
    const dynRegistry = createVideoAdapterRegistry(dynSend)
    const dynModels = await dynRegistry.getDynamicModels('siliconflow', {
      id: 'dyn-sf', providerId: 'siliconflow', name: 'SF', modelId: 'MiniMaxAI/MiniMax-H3',
      baseURL: SILICONFLOW_VIDEO_BASE_URL, apiKey: 'mock-key', enabled: true,
    })
    expect(dynModels).toHaveLength(1)
    expect(dynModels[0]).toMatchObject({ id: 'MiniMaxAI/MiniMax-H3', capabilities: { text2video: true, firstFrame: false } })
  })

  it('runs DashScope Wan T2V and KF2V with X-DashScope-Async header and strips compatible-mode suffix', async () => {
    const t2v = await setupVideoFixture('dashscope', DASHSCOPE_WAN22_T2V, `${DASHSCOPE_VIDEO_BASE_URL}/compatible-mode/v1`)
    t2v.send
      .mockResolvedValueOnce(Response.json({ data: [{ id: 'qwen-plus' }] }))
      .mockResolvedValueOnce(Response.json({ output: { task_id: 'ds-task-1' } }))
      .mockResolvedValueOnce(Response.json({ output: { task_status: 'SUCCEEDED', video_url: 'https://cdn.ds.test/v.mp4' }, usage: { video_duration: 5 } }))

    await t2v.service.testConnection(t2v.config.id)
    const id = await t2v.service.create({
      configId: t2v.config.id, providerId: 'dashscope', modelId: DASHSCOPE_WAN22_T2V, model: DASHSCOPE_WAN22_T2V,
      prompt: 'Mountain sunrise', params: { resolution: '1080P', ratio: '16:9' }, references: [],
    })
    expect(id).toBe('ds-task-1')
    expect(t2v.send.mock.calls[1][0]).toBe(`${DASHSCOPE_VIDEO_BASE_URL}/api/v1/services/aigc/video-generation/video-synthesis`)
    expect(new Headers(t2v.send.mock.calls[1][1]?.headers).get('X-DashScope-Async')).toBe('enable')
    expect(await t2v.service.query(id, t2v.config.id)).toEqual({
      id, status: 'succeeded', videoUrl: 'https://cdn.ds.test/v.mp4', usage: { outputSeconds: 5 },
    })

    const kf2v = await setupVideoFixture('dashscope', DASHSCOPE_WAN22_KF2V, DASHSCOPE_VIDEO_BASE_URL)
    kf2v.send.mockResolvedValueOnce(Response.json({ output: { task_id: 'ds-kf-1' } }))
    await kf2v.service.create({
      configId: kf2v.config.id, providerId: 'dashscope', modelId: DASHSCOPE_WAN22_KF2V, model: DASHSCOPE_WAN22_KF2V,
      prompt: 'Morph smoothly', params: { resolution: '720P' }, references: [pngRef('first_frame'), pngRef('last_frame')],
    })
    expect(kf2v.send.mock.calls[0][0]).toBe(`${DASHSCOPE_VIDEO_BASE_URL}/api/v1/services/aigc/image2video/video-synthesis`)
    expect(JSON.parse(String(kf2v.send.mock.calls[0][1]?.body)).input).toMatchObject({
      first_frame_url: 'data:image/png;base64,AAAA',
      last_frame_url: 'data:image/png;base64,AAAA',
    })
  })

  it('runs Gemini Veo predictLongRunning and operation polling with x-goog-api-key', async () => {
    const { service, config, send } = await setupVideoFixture('gemini', GEMINI_VEO_31_FAST, GEMINI_VIDEO_BASE_URL)
    const opName = 'models/veo-3.1-fast-generate-preview/operations/op-123'
    send
      .mockResolvedValueOnce(Response.json({ models: [{ name: 'models/gemini-2.5-flash' }] }))
      .mockResolvedValueOnce(Response.json({ name: opName, done: false }))
      .mockResolvedValueOnce(Response.json({ name: opName, done: false }))
      .mockResolvedValueOnce(Response.json({
        name: opName,
        done: true,
        response: { generateVideoResponse: { generatedSamples: [{ video: { uri: 'https://cdn.google.test/veo.mp4' } }] } },
      }))

    await service.testConnection(config.id)
    const id = await service.create({
      configId: config.id, providerId: 'gemini', modelId: GEMINI_VEO_31_FAST, model: GEMINI_VEO_31_FAST,
      prompt: 'Butterfly in a garden', params: { duration: 8, resolution: '1080p', ratio: '16:9' },
      references: [pngRef('first_frame'), pngRef('last_frame')],
    })
    expect(id).toBe(opName)
    expect(new Headers(send.mock.calls[1][1]?.headers).get('x-goog-api-key')).toBe('mock-key')
    expect(JSON.parse(String(send.mock.calls[1][1]?.body)).instances[0]).toMatchObject({
      image: { bytesBase64Encoded: 'AAAA', mimeType: 'image/png' },
      lastFrame: { bytesBase64Encoded: 'AAAA', mimeType: 'image/png' },
    })
    expect(await service.query(id, config.id)).toEqual({ id, status: 'running' })
    expect(await service.query(id, config.id)).toEqual({ id, status: 'succeeded', videoUrl: 'https://cdn.google.test/veo.mp4' })
  })

  it('runs Gemini Omni Interactions API submit, inline MP4 polling, cancel, and dynamic video discovery', async () => {
    const { service, config, send } = await setupVideoFixture('gemini', GEMINI_OMNI_12_FLASH, GEMINI_VIDEO_BASE_URL)
    const interactionId = 'v1_interaction_123'
    send
      .mockResolvedValueOnce(Response.json({ id: interactionId, status: 'in_progress' }))
      .mockResolvedValueOnce(Response.json({ id: interactionId, status: 'in_progress' }))
      .mockResolvedValueOnce(Response.json({
        id: interactionId,
        status: 'completed',
        usage: { total_output_tokens: 23168, total_tokens: 23814 },
        steps: [{ type: 'model_output', content: [{ type: 'video', mime_type: 'video/mp4', data: 'AAAA' }] }],
      }))
      .mockResolvedValueOnce(Response.json({ id: interactionId, status: 'cancelled' }))

    const id = await service.create({
      configId: config.id, providerId: 'gemini', modelId: GEMINI_OMNI_12_FLASH, model: GEMINI_OMNI_12_FLASH,
      prompt: 'Morning teacup steam', params: { duration: 4, resolution: '720p', ratio: '16:9' },
      references: [pngRef('first_frame')],
    })
    expect(id).toBe(interactionId)
    expect(send.mock.calls[0][0]).toBe(`${GEMINI_VIDEO_BASE_URL}/v1beta/interactions`)
    expect(JSON.parse(String(send.mock.calls[0][1]?.body))).toMatchObject({
      model: GEMINI_OMNI_12_FLASH,
      background: true,
      response_format: { type: 'video', aspect_ratio: '16:9', resolution: '720p', duration: '4s' },
      input: [
        { type: 'image', data: 'AAAA', mime_type: 'image/png' },
        { type: 'text', text: 'Morning teacup steam' },
      ],
    })
    expect(await service.query(id, config.id)).toEqual({ id, status: 'running' })
    expect(await service.query(id, config.id)).toEqual({
      id,
      status: 'succeeded',
      videoUrl: 'data:video/mp4;base64,AAAA',
      usage: { outputTokens: 23168, totalTokens: 23814 },
    })
    await service.cancel(id, config.id)
    expect(send.mock.calls[3][0]).toBe(`${GEMINI_VIDEO_BASE_URL}/v1beta/interactions/${interactionId}/cancel`)

    const dynSend = vi.fn<typeof fetch>().mockResolvedValueOnce(
      Response.json({ models: [{ name: 'models/gemini-2.5-flash' }, { name: 'models/gemini-omni-1.2-flash' }] }),
    )
    const dynModels = await createVideoAdapterRegistry(dynSend).getDynamicModels('gemini', {
      id: 'dyn-gem', providerId: 'gemini', name: 'Gemini', modelId: GEMINI_OMNI_12_FLASH,
      baseURL: GEMINI_VIDEO_BASE_URL, apiKey: 'mock-key', enabled: true,
    })
    expect(dynModels.map(m => m.id)).toEqual(['gemini-omni-1.2-flash'])
  })

  it('registers Volcengine Ark text presets and supports tri-modal volcengine-ark family', () => {
    const textRegistry = createTextAdapterRegistry()
    const arkModels = textRegistry.getStaticModels('volcengine-ark')
    expect(arkModels.length).toBeGreaterThanOrEqual(3)
    expect(arkModels[0].id).toContain('doubao-seed')
    expect(getProviderFamilySpec('volcengine-ark').supportedModalities).toEqual(['text', 'image', 'video'])
  })

  it('enables Magpie & OpenAI-compatible gateway image generation without requiring an API key', async () => {
    expect(getProviderFamilySpec('magpie').supportedModalities).toEqual(['text', 'image'])
    const imageRegistry = createImageAdapterRegistry()
    const adapter = imageRegistry.getAdapter('openai-compatible')
    expect(adapter.getProvider().requiresApiKey).toBe(false)
    expect(adapter.getModels()).toEqual([])

    const conn: ProviderConnection = {
      id: 'conn_magpie',
      familyId: 'magpie',
      name: 'Magpie Local',
      enabled: true,
      region: 'default',
      baseURL: 'http://127.0.0.1:3425/v1',
      authKind: 'none',
      auth: { customHeaders: { 'X-Gateway-Client': 'po-test' } },
      capabilities: {
        image: {
          modality: 'image',
          enabled: true,
          adapterId: 'openai-compatible',
          models: [{ legacyConfigId: 'img-magpie', modelId: 'local-flux', enabled: true }],
        },
      },
      createdAt: 1,
      updatedAt: 1,
    }
    const compiled = compileImageModelConfig(conn, conn.capabilities.image!, conn.capabilities.image!.models[0], imageRegistry)
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({ data: [{ b64_json: 'iVBORw0KGgo=' }] }),
    )
    try {
      const result = await adapter.generate({ configId: compiled.id, prompt: 'A red apple' }, compiled)
      expect(result.images).toHaveLength(1)
      const headers = fetchSpy.mock.calls[0][1]?.headers as Record<string, string>
      expect(headers.Authorization).toBeUndefined()
      expect(headers['X-Gateway-Client']).toBe('po-test')
    } finally {
      fetchSpy.mockRestore()
    }
  })
})

describe('Tier 2: fal.ai dual-modality aggregator', () => {
  it('performs zero-cost connection probe via api.fal.ai/v1/models and supports custom video model IDs', async () => {
    expect(getProviderFamilySpec('fal').supportedModalities).toEqual(['image', 'video'])
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ models: [{ endpoint_id: FAL_VEO31_T2V }] }))
    const probe = createConnectionProbeService({ fetchFn: fetchMock })
    const conn: ProviderConnection = {
      id: 'conn_fal',
      familyId: 'fal',
      name: 'fal.ai',
      enabled: true,
      region: 'default',
      authKind: 'api-key',
      auth: { apiKey: 'fal-secret-key' },
      capabilities: {
        video: {
          modality: 'video',
          enabled: true,
          adapterId: 'fal',
          models: [{ legacyConfigId: 'vid-fal', modelId: 'fal-ai/custom-org/text-to-video', enabled: true }],
        },
      },
      createdAt: 1,
      updatedAt: 1,
    }
    const probeRes = await probe.testConnectionDraft(conn)
    expect(probeRes).toMatchObject({ ok: true, probeMode: 'models-list', discoveredModelCount: 1 })
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.fal.ai/v1/models?limit=1')
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization')).toBe('Key fal-secret-key')

    const compiled = compileVideoModelConfig(conn, conn.capabilities.video!, conn.capabilities.video!.models[0])
    expect(compiled.modelId).toBe('fal-ai/custom-org/text-to-video')
  })

  it('submits, polls, fetches result, and cancels fal.ai video queue tasks', async () => {
    const { service, config, send } = await setupVideoFixture('fal', FAL_KLING_I2V, FAL_VIDEO_BASE_URL)
    send
      .mockResolvedValueOnce(Response.json({ request_id: 'req-999', status: 'IN_QUEUE' }))
      .mockResolvedValueOnce(Response.json({ status: 'IN_PROGRESS' }))
      .mockResolvedValueOnce(Response.json({ status: 'COMPLETED' }))
      .mockResolvedValueOnce(Response.json({ video: { url: 'https://v3.fal.media/files/out.mp4' } }))
      .mockResolvedValueOnce(Response.json({ status: 'OK' }))

    const taskId = await service.create({
      configId: config.id, providerId: 'fal', modelId: FAL_KLING_I2V, model: FAL_KLING_I2V,
      prompt: 'Smooth dolly in', params: { duration: 5, ratio: '16:9' },
      references: [pngRef('first_frame'), pngRef('last_frame')],
    })
    expect(taskId).toBe(`fal:${FAL_KLING_I2V}:req-999`)
    expect(await service.query(taskId, config.id)).toEqual({ id: taskId, status: 'running' })
    expect(await service.query(taskId, config.id)).toEqual({
      id: taskId, status: 'succeeded', videoUrl: 'https://v3.fal.media/files/out.mp4',
    })
    await service.cancel(taskId, config.id)
    expect(send.mock.calls[4][0]).toBe(`${FAL_VIDEO_BASE_URL}/${FAL_KLING_I2V}/requests/req-999/cancel`)
    expect(send.mock.calls[4][1]?.method).toBe('PUT')
  })

  it('submits and polls fal.ai image queue tasks for FLUX models', async () => {
    const send = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ request_id: 'img-req-1', status: 'IN_QUEUE' }))
      .mockResolvedValueOnce(Response.json({ status: 'COMPLETED' }))
      .mockResolvedValueOnce(Response.json({ images: [{ url: 'https://v3.fal.media/files/flux.png', content_type: 'image/png' }], seed: 42 }))

    const adapter = new FalImageAdapter(send, 1, 5000)
    const config = {
      id: 'fal-img-1',
      name: 'fal.ai',
      providerId: 'fal',
      modelId: 'fal-ai/flux-pro/v1.1',
      enabled: true,
      connectionConfig: { apiKey: 'fal-key', baseURL: FAL_VIDEO_BASE_URL },
      provider: adapter.getProvider(),
      model: adapter.getModels()[0],
    }
    const result = await adapter.generate({ configId: config.id, prompt: 'Neon skyline' }, config)
    expect(result.images).toEqual([{ url: 'https://v3.fal.media/files/flux.png', mimeType: 'image/png' }])
    expect(new Headers(send.mock.calls[0][1]?.headers).get('Authorization')).toBe('Key fal-key')
  })
})

describe('Tier 3 (Core): Arena video contestant & backward compatibility', () => {
  it('accepts video contestants and preserves interrupted video taskId across normalizeArenaState', () => {
    const state = createArenaState()
    const videoCol = createArenaContestant({
      id: 'col-v',
      kind: 'video',
      configKey: 'video_fal_1',
      modelId: FAL_VEO31_T2V,
      paramOverrides: { duration: 8, resolution: '1080p', audio: true },
    })
    state.contestants.push(videoCol)
    state.results[videoCol.id] = {
      runId: 'run-v1',
      fingerprint: 'fp-v1',
      prompt: 'Drone shot',
      inputs: [],
      model: videoCol,
      effective: describeRuntimeVideoModel({
        providerId: 'fal',
        modelId: FAL_VEO31_T2V,
        baseURL: 'https://user:secret@queue.fal.run?token=abc',
        params: { duration: 8 },
      }),
      status: 'running',
      output: { result: '', reasoning: '' },
      images: [],
      video: {
        taskId: `fal:${FAL_VEO31_T2V}:req-abc`,
        status: 'running',
        configId: 'video_fal_1',
        providerId: 'fal',
        modelId: FAL_VEO31_T2V,
        params: { duration: 8, resolution: '1080p' },
        coverImage: { _type: 'image-ref', id: 'cover-1' },
        cost: { amount: 0.4, currency: 'USD', basis: 'clip', estimated: true },
        submittedAt: 1000,
      },
      startedAt: 1000,
    }

    expect(isArenaState(state)).toBe(true)
    expect(JSON.stringify(state.results[videoCol.id].effective)).not.toMatch(/secret|token=abc/)

    const normalized = normalizeArenaState(state)
    expect(normalized.results[videoCol.id].status).toBe('error')
    expect(normalized.results[videoCol.id].error).toBe('arena.videoInterrupted')
    expect(normalized.results[videoCol.id].video?.taskId).toBe(`fal:${FAL_VEO31_T2V}:req-abc`)
    expect(normalized.contestants.find(c => c.id === videoCol.id)?.paramOverrides).toEqual({
      duration: 8, resolution: '1080p', audio: true,
    })
  })
})
