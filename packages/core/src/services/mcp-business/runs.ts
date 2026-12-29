import { v4 as randomUUID } from 'uuid';
import { jsonrepair } from 'jsonrepair';
import { hashText } from '../../utils/portable-crypto';
import { extractBalancedJson, extractJsonFence } from '../../utils/json-response';
import { createDesktopRunRepository, DesktopRunRepositoryError, type DesktopRun } from '../desktop-runs/repository';
import { createRunArchive } from '../desktop-runs/archive';
import { createComparisonRepository } from '../text-comparison/repository';
import { decodeTextModelSelection } from '../model/selection';
import { buildPromptExecutionContext, scanVariableNames, type StreamHandlers } from '../../index';
import { createReadonlyAssetReader, type AssetReaderRevisionKeys } from '../asset-reader/reader';
import type { AssetVersionSelection } from '../asset-reader/types';
import type { PromptRecordType } from '../history/types';
import type { IPreferenceService } from '../preference/types';
import { createVideoService } from '../video/service';
import type { VideoCapabilityMode, VideoParams, VideoReference } from '../video/types';
import { resolveVideoConfigModel, videoWireModel } from '../video-model/catalog';
import type { VideoModelConfig } from '../video-model/manager';
import { BusinessStage, redactConfiguration, type BusinessStorage, type Snapshot } from './services';
import { DesktopBusinessError, assertJson, publicBusinessError } from './catalog';

export const runKinds = ['optimize', 'optimize-message', 'iterate', 'test', 'test-conversation', 'evaluate', 'image', 'test-batch',
  'extract-variables', 'generate-variable-values', 'model-list', 'model-test', 'image-model-list', 'image-model-test', 'image-understand',
  'video', 'video-model-test', 'video-understand'] as const;

function abortableDelay(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.reject(signal.reason);
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function isValidVideoUnderstandingSource(video: unknown): boolean {
  if (!video || typeof video !== 'object' || Array.isArray(video)) return false;
  const source = video as Record<string, unknown>;
  if (source.kind === 'url') {
    if (typeof source.url !== 'string' || !source.url.trim()) return false;
    try {
      const parsed = new URL(source.url);
      return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch { return false; }
  }
  if (source.kind === 'inline') {
    return typeof source.mimeType === 'string' && source.mimeType.trim().length > 0 &&
      typeof source.data === 'string' && source.data.length > 0 && source.data.length <= 28 * 1024 * 1024;
  }
  return false;
}

export function extractReplicatedVideoPrompt(content: string): string {
  const trimmed = content.trim();
  const fenced = extractJsonFence(trimmed, { allowUnlabeled: true }).trim();
  if (!fenced.startsWith('{')) {
    return trimmed;
  }
  const candidate = extractBalancedJson(fenced) ?? fenced;
  try {
    const parsed = JSON.parse(candidate) as { prompt?: unknown };
    if (typeof parsed?.prompt === 'string' && parsed.prompt.trim()) return parsed.prompt.trim();
  } catch {
    try {
      const parsed = JSON.parse(jsonrepair(candidate)) as { prompt?: unknown };
      if (typeof parsed?.prompt === 'string' && parsed.prompt.trim()) return parsed.prompt.trim();
    } catch { /* Fall back to raw trimmed response text. */ }
  }
  return trimmed;
}
export interface RunInput {
  kind: typeof runKinds[number];
  request: Record<string, unknown>;
  source?: AssetVersionSelection;
  promptField?: 'systemPrompt' | 'userPrompt';
  inputRunId?: string;
  timeoutMs?: number;
}
type ActiveRun = { controller: AbortController; task: Promise<void>; state: DesktopRun };
type RunResult = Pick<DesktopRun, 'status' | 'output' | 'toolCalls' | 'error'>;

function sourcePrompt(kind: string, request: Record<string, unknown>): unknown {
  if (kind === 'optimize-message' && Array.isArray(request.messages)) {
    // Match the turn and version that optimizeMessageStream actually optimized.
    const selected = request.messages.find(message => message?.id === request.selectedMessageId);
    if (typeof selected?.content === 'string') return selected.content;
  }
  return request.targetPrompt ?? request.originalPrompt;
}

export class ProductRuns {
  readonly repository;
  private readonly archive;
  private readonly active = new Map<string, ActiveRun>();
  private closing = false;

  constructor(private readonly provider: BusinessStorage, private readonly sourceId: string,
    private readonly owner: { id: string; isGone(id: string): boolean | Promise<boolean> }, private readonly revisionKeys: AssetReaderRevisionKeys) {
    this.repository = createDesktopRunRepository(provider);
    this.archive = createRunArchive(this.repository, createComparisonRepository(provider));
  }

  async start(input: RunInput, requestKey: string, snapshot: Snapshot): Promise<DesktopRun> {
    assertJson(input);
    if (this.closing) throw new DesktopBusinessError('SOURCE_CLOSING');
    if (!input || typeof input !== 'object' || !runKinds.includes(input.kind) || !input.request ||
      typeof input.request !== 'object' || Array.isArray(input.request) ||
      Object.keys(input).some(key => !['kind', 'request', 'source', 'promptField', 'inputRunId', 'timeoutMs'].includes(key))) {
      throw new DesktopBusinessError('INVALID_INPUT');
    }
    if (input.promptField !== undefined && !['systemPrompt', 'userPrompt'].includes(input.promptField)) throw new DesktopBusinessError('INVALID_INPUT');
    if (input.source && (!input.source.expectedRevision || typeof input.source.expectedRevision !== 'string')) {
      throw new DesktopBusinessError('ASSET_REVISION_REQUIRED');
    }
    if ('configSnapshot' in input.request || 'modelConfig' in input.request) throw new DesktopBusinessError('USE_SAVED_MODEL_CONFIGURATION');
    if (input.timeoutMs !== undefined && (!Number.isInteger(input.timeoutMs) || input.timeoutMs < 100 || input.timeoutMs > 600_000)) {
      throw new DesktopBusinessError('INVALID_TIMEOUT');
    }
    const requestHash = hashText(JSON.stringify(input));
    const runs = await this.repository.list();
    const previous = runs.find(run => run.requestKey === requestKey);
    if (previous) {
      if (previous.deleted) throw new DesktopBusinessError('RUN_DELETED');
      if (previous.requestHash !== requestHash) throw new DesktopBusinessError('REQUEST_KEY_REUSED');
      return this.get(previous.id);
    }
    if (this.active.size >= 4) throw new DesktopBusinessError('RUN_CAPACITY_REACHED');
    const stage = new BusinessStage(snapshot);
    const request = structuredClone(input.request);
    if (input.inputRunId) {
      const dependency = await this.get(input.inputRunId);
      if (dependency.status !== 'succeeded') throw new DesktopBusinessError('INPUT_RUN_NOT_SUCCEEDED');
      const output = dependency.output ?? dependency.partial;
      if (typeof output !== 'string' || !output.trim()) throw new DesktopBusinessError('INPUT_RUN_NOT_TEXT');
      const original = (dependency.input as { request?: Record<string, unknown> })?.request ?? {};
      if (input.kind === 'test') request[input.promptField ?? 'systemPrompt'] = output;
      else if (input.kind === 'optimize') request.targetPrompt ??= output;
      else if (input.kind === 'iterate') {
        request.originalPrompt ??= sourcePrompt(dependency.kind, original) ?? output;
        request.lastOptimizedPrompt ??= output;
      } else if (input.kind === 'image' || input.kind === 'video') {
        request.prompt ??= output;
      } else if (input.kind === 'evaluate') {
        if (request.type === 'result') {
          // testPromptStream omits the system turn when it is absent or blank.
          const userOnlyTest = dependency.kind === 'test' &&
            (typeof original.systemPrompt !== 'string' || !original.systemPrompt.trim());
          const promptText = userOnlyTest ? original.userPrompt : original.systemPrompt;
          request.target ??= { workspacePrompt: dependency.kind === 'optimize' ? output : promptText || original.userPrompt };
          request.testCase = { id: dependency.id, input: { kind: 'text', label: 'MCP test input', content: original.userPrompt ?? '' } };
          request.snapshot = { id: dependency.id, label: 'MCP test result', testCaseId: dependency.id,
            promptRef: { kind: 'custom' }, promptText: promptText ?? '', output, modelKey: original.modelKey };
        } else {
          const refPrompt = sourcePrompt(dependency.kind, original);
          const baseTarget = request.target && typeof request.target === 'object' && !Array.isArray(request.target)
            ? request.target as Record<string, unknown> : {};
          request.target = {
            ...baseTarget,
            workspacePrompt: baseTarget.workspacePrompt ?? output,
            ...(typeof refPrompt === 'string' && refPrompt && baseTarget.referencePrompt === undefined ? { referencePrompt: refPrompt } : {}),
          };
        }
      } else throw new DesktopBusinessError('INPUT_RUN_NOT_SUPPORTED');
    }
    if (input.source) {
      const reader = createReadonlyAssetReader(stage, { sourceId: this.sourceId, sourceEpoch: 'business-v1' }, this.revisionKeys);
      const version = await reader.getAssetVersion(input.source);
      const text = version.content.text;
      if (input.kind === 'optimize') request.targetPrompt = text;
      else if (input.kind === 'iterate') request.originalPrompt = text;
      else if (input.kind === 'test') request[input.promptField ?? 'systemPrompt'] = text;
      else if (input.kind === 'image' || input.kind === 'video') request.prompt = text;
      else if (input.kind === 'evaluate') request.target = { ...(request.target as object ?? {}), workspacePrompt: text };
      else throw new DesktopBusinessError('SOURCE_NOT_SUPPORTED_FOR_RUN');
    }
    const prepareTest = async (candidate: Record<string, unknown>) => {
      if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate) || 'configSnapshot' in candidate || 'modelConfig' in candidate) {
        throw new DesktopBusinessError('INVALID_CANDIDATE');
      }
      if (candidate.source) {
        const selection = candidate.source as AssetVersionSelection;
        if (!selection.expectedRevision) throw new DesktopBusinessError('ASSET_REVISION_REQUIRED');
        const reader = createReadonlyAssetReader(stage, { sourceId: this.sourceId, sourceEpoch: 'business-v1' }, this.revisionKeys);
        const version = await reader.getAssetVersion(selection);
        if (candidate.promptField !== undefined && !['systemPrompt', 'userPrompt'].includes(candidate.promptField as string)) throw new DesktopBusinessError('INVALID_INPUT');
        candidate[(candidate.promptField as string) ?? 'systemPrompt'] = version.content.text;
      }
      if (candidate.variables !== undefined || candidate.source || (input.kind === 'test' && input.source)) {
        const supplied = candidate.variables === undefined ? {} : candidate.variables;
        if (!supplied || typeof supplied !== 'object' || Array.isArray(supplied) || Object.values(supplied).some(value => typeof value !== 'string')) {
          throw new DesktopBusinessError('INVALID_VARIABLES');
        }
        const saved = snapshot.get('pref:variableManager.storage');
        const defaults = saved ? JSON.parse(saved).customVariables : {};
        const used: Record<string, string> = Object.create(null);
        for (const [field, rawField] of [['systemPrompt', 'rawSystemPrompt'], ['userPrompt', 'rawUserPrompt']]) {
          const prompt = candidate[field];
          if (typeof prompt !== 'string') continue;
          const available = { ...defaults, ...supplied, currentPrompt: prompt, userQuestion: prompt };
          const variables = Object.fromEntries(scanVariableNames(prompt).filter(key =>
            Object.prototype.hasOwnProperty.call(available, key) && typeof available[key] === 'string').map(key => [key, available[key]]));
          const rendered = buildPromptExecutionContext(prompt, variables, 1024 * 1024);
          if (rendered.missingVariables.length) throw new DesktopBusinessError('MISSING_VARIABLES');
          if (rendered.forbiddenTemplateSyntax.length) throw new DesktopBusinessError('FORBIDDEN_TEMPLATE_SYNTAX');
          candidate[rawField] = prompt;
          candidate[field] = rendered.renderedContent;
          Object.assign(used, variables);
        }
        candidate.variables = used;
      }
      return candidate;
    };
    if (input.kind === 'test') await prepareTest(request);
    if (input.kind === 'test-batch') {
      if (!Array.isArray(request.candidates) || request.candidates.length < 2 || request.candidates.length > 4) throw new DesktopBusinessError('INVALID_CANDIDATES');
      request.candidates = await Promise.all(request.candidates.map(candidate => prepareTest(candidate)));
    }
    const candidates = input.kind === 'test-batch' ? request.candidates as Record<string, unknown>[] : [request];
    const executionModels = [];
    const imageKind = ['image', 'image-model-list', 'image-model-test'].includes(input.kind);
    const videoKind = ['video', 'video-model-test'].includes(input.kind);
    for (const candidate of candidates) {
      if (videoKind) {
        const key = candidate.configId ?? candidate.modelKey;
        if (typeof key !== 'string' || !key.trim()) throw new DesktopBusinessError('INVALID_MODEL_KEY');
        const config = await (await stage.service('videoModels')).getConfig(key) as VideoModelConfig;
        if (input.kind === 'video') {
          if (!config.enabled) throw new DesktopBusinessError('MODEL_DISABLED');
          if (candidate.modelId !== undefined && (typeof candidate.modelId !== 'string' || !resolveVideoConfigModel(config, candidate.modelId))) {
            throw new DesktopBusinessError('MODEL_NOT_FOUND');
          }
          if (typeof candidate.prompt !== 'string' || !candidate.prompt.trim()) throw new DesktopBusinessError('INVALID_INPUT');
        }
        executionModels.push(redactConfiguration({ configKey: key, name: config.name, providerId: config.providerId,
          modelId: (candidate.modelId as string | undefined) ?? config.modelId, coverage: 'frozen-saved-config' }));
        continue;
      }
      const key = candidate.modelKey ?? candidate.evaluationModelKey ?? candidate.extractionModelKey ?? candidate.generationModelKey ?? candidate.configId;
      if (typeof key !== 'string') throw new DesktopBusinessError('INVALID_MODEL_KEY');
      if (input.kind === 'image' && !candidate.configId) candidate.configId = key;
      const stored = JSON.parse(snapshot.get(imageKind ? 'image-models' : 'models') ?? '{}') as Record<string, unknown>;
      const configKey = imageKind ? key : decodeTextModelSelection(key)?.configId ?? key;
      if (!Object.prototype.hasOwnProperty.call(stored, configKey)) throw new DesktopBusinessError('MODEL_NOT_CONFIGURED');
      const config = await (await stage.service(imageKind ? 'imageModels' : 'models'))[imageKind ? 'getConfig' : 'getModel'](key) as Record<string, unknown> | null;
      if (!config) throw new DesktopBusinessError('MODEL_NOT_FOUND');
      if (!imageKind && (config.providerId === 'chatgpt-subscription' ||
        (config.providerMeta as { id?: string } | undefined)?.id === 'chatgpt-subscription' ||
        configKey.startsWith('chatgpt-subscription:'))) {
        throw new DesktopBusinessError('SUBSCRIPTION_AUTH_UNAVAILABLE');
      }
      executionModels.push(redactConfiguration({ configKey, name: config.name, providerId: config.providerId,
        modelId: config.modelId, paramOverrides: config.paramOverrides, coverage: 'frozen-saved-config' }));
    }
    if (input.kind === 'video-understand' && !isValidVideoUnderstandingSource(request.video)) {
      throw new DesktopBusinessError('INVALID_VIDEO_INPUT');
    }
    const persistedRequest = input.kind === 'video-understand' &&
      request.video && typeof request.video === 'object' && (request.video as { kind?: unknown }).kind === 'inline'
      ? { ...request, video: { kind: 'inline', mimeType: (request.video as { mimeType?: unknown }).mimeType, data: '[INLINE_VIDEO_OMITTED]' } }
      : request;
    const state: DesktopRun = {
      id: randomUUID(), requestKey, requestHash, ownerId: this.owner.id, kind: input.kind,
      status: 'running', createdAt: Date.now(), updatedAt: Date.now(), saved: false,
      input: redactConfiguration({ ...input, request: persistedRequest, executionModels, sourceRevision: input.source?.expectedRevision }), partial: '', reasoning: '',
    };
    if (this.closing) throw new DesktopBusinessError('SOURCE_CLOSING');
    for (const run of await this.repository.list()) await this.reconcile(run, true);
    if (this.closing) throw new DesktopBusinessError('SOURCE_CLOSING');
    const persisted = await this.repository.create(state);
    if (persisted.id !== state.id) return this.get(persisted.id);
    if (this.closing) return this.finish(state, {
      status: 'cancelled', error: publicBusinessError(new DesktopBusinessError('SOURCE_CLOSING')),
    });
    const controller = new AbortController();
    const active: ActiveRun = { controller, state, task: Promise.resolve() };
    this.active.set(state.id, active);
    const defaultTimeoutMs = input.kind === 'video' ? 300_000 : 180_000;
    active.task = this.execute(stage, input.kind, request, controller, state, input.timeoutMs ?? defaultTimeoutMs)
      .finally(() => { if (state.error?.code !== 'RUN_PERSISTENCE_FAILED') this.active.delete(state.id); });
    return structuredClone(state);
  }

  private async finish(state: DesktopRun, result: RunResult): Promise<DesktopRun> {
    // A run can fit at admission but exceed the shared limit once it has output.
    // Always recheck ownership and peer cancellation against the latest revision.
    for (const detail of ['full', 'error', 'status'] as const) {
      try {
        return await this.repository.update(state.id, current => {
          if (current.status !== 'running' || current.ownerId !== state.ownerId) return null;
          const outcome: RunResult = current.cancelRequested
            ? { status: 'cancelled', error: publicBusinessError(new DesktopBusinessError('RUN_CANCELLED')) }
            : result;
          if (detail === 'full') return { ...state, ...outcome };

          const status = outcome.status === 'cancelled' ? 'cancelled' : 'failed';
          // Even at the exact limit, dropping the two empty stream fields frees
          // enough space to release the slot without changing the original input.
          if (detail === 'status') return { status, partial: undefined, reasoning: undefined };
          return { status, error: outcome.error ?? publicBusinessError(new DesktopBusinessError('RUN_STORE_FULL')) };
        });
      } catch (error) {
        if (!(error instanceof DesktopRunRepositoryError) || error.code !== 'RUN_STORE_FULL') throw error;
      }
    }
    throw new DesktopRunRepositoryError('RUN_STORE_FULL');
  }

  private async execute(stage: BusinessStage, kind: RunInput['kind'], request: Record<string, unknown>,
    controller: AbortController, state: DesktopRun, timeoutMs: number): Promise<void> {
    const timer = setTimeout(() => controller.abort(new DesktopBusinessError('RUN_TIMEOUT')), timeoutMs);
    let pollPending = false;
    const cancellationTimer = setInterval(() => {
      if (pollPending) return;
      pollPending = true;
      void this.repository.get(state.id).then(run => {
        if (run.cancelRequested) controller.abort(new DesktopBusinessError('RUN_CANCELLED'));
      }).catch(() => {}).finally(() => { pollPending = false; });
    }, 500);
    let toolCalls: DesktopRun['toolCalls'];
    const handlers: StreamHandlers = {
      signal: controller.signal,
      onToken: token => {
        controller.signal.throwIfAborted();
        if ((state.partial?.length ?? 0) + token.length > 4 * 1024 * 1024) {
          controller.abort(new DesktopBusinessError('OUTPUT_LIMIT_REACHED'));
          controller.signal.throwIfAborted();
        }
        state.partial += token;
      },
      onReasoningToken: token => {
        controller.signal.throwIfAborted();
        if ((state.reasoning?.length ?? 0) + token.length > 4 * 1024 * 1024) {
          controller.abort(new DesktopBusinessError('OUTPUT_LIMIT_REACHED'));
          controller.signal.throwIfAborted();
        }
        state.reasoning += token;
      },
      onComplete: response => {
        // Use the assembled calls, since streamed deltas can refer to the same call.
        if (kind === 'test-conversation' && response?.toolCalls?.length) {
          toolCalls = response.toolCalls.map(({ id, type, function: fn }) => ({
            id, type, function: { name: fn.name, arguments: fn.arguments },
          }));
        }
      },
      onError: error => { throw error; },
    };
    let result: RunResult;
    try {
      let onAbort: (() => void) | undefined;
      const interrupted = new Promise<never>((_resolve, reject) => {
        onAbort = () => reject(controller.signal.reason);
        controller.signal.addEventListener('abort', onAbort, { once: true });
        if (controller.signal.aborted) onAbort();
      });
      let output: unknown;
      try { output = await Promise.race([this.perform(stage, kind, request, handlers, state), interrupted]); }
      finally { if (onAbort) controller.signal.removeEventListener('abort', onAbort); }
      controller.signal.throwIfAborted();
      result = { status: 'succeeded', output: output ?? state.partial };
      if (toolCalls) result.toolCalls = toolCalls;
    } catch (error) {
      result = { status: controller.signal.aborted ? 'cancelled' : 'failed',
        error: publicBusinessError(controller.signal.aborted ? controller.signal.reason : error) };
    } finally {
      clearTimeout(timer);
      clearInterval(cancellationTimer);
    }
    // Readers of the active run must see the same outcome as the stored run.
    try { Object.assign(state, await this.finish(state, result)); }
    catch {
      Object.assign(state, result);
      delete state.toolCalls;
      state.updatedAt = Date.now();
      state.error = publicBusinessError(new DesktopBusinessError('RUN_PERSISTENCE_FAILED'));
      state.status = 'failed';
    }
  }

  private async perform(stage: BusinessStage, kind: RunInput['kind'], request: Record<string, unknown>, handlers: StreamHandlers, state?: DesktopRun): Promise<unknown> {
    handlers.signal?.throwIfAborted();
    if (kind === 'extract-variables') {
      const service = await stage.service('variableExtraction');
      handlers.signal?.throwIfAborted();
      return service.extract(request);
    }
    if (kind === 'generate-variable-values') {
      const service = await stage.service('variableValues');
      handlers.signal?.throwIfAborted();
      return service.generate(request);
    }
    if (kind === 'model-list' || kind === 'model-test') {
      if (typeof request.modelKey !== 'string') throw new DesktopBusinessError('INVALID_MODEL_KEY');
      const service = await stage.service('llm');
      handlers.signal?.throwIfAborted();
      if (kind === 'model-list') return service.fetchModelList(request.modelKey);
      await service.testConnection(request.modelKey); return { connected: true };
    }
    if (kind === 'image-model-list' || kind === 'image-model-test') {
      const key = request.modelKey ?? request.configId;
      if (typeof key !== 'string') throw new DesktopBusinessError('INVALID_MODEL_KEY');
      const config = await (await stage.service('imageModels')).getConfig(key) as { providerId: string; connectionConfig: unknown } | null;
      if (!config) throw new DesktopBusinessError('MODEL_NOT_FOUND');
      const service = await stage.service('image');
      handlers.signal?.throwIfAborted();
      return kind === 'image-model-list' ? service.getDynamicModels(config.providerId, config.connectionConfig) : service.testConnection(config);
    }
    if (kind === 'video-model-test') {
      const configId = request.configId ?? request.modelKey;
      if (typeof configId !== 'string') throw new DesktopBusinessError('INVALID_MODEL_KEY');
      const preferences = await stage.service('settings') as unknown as IPreferenceService;
      handlers.signal?.throwIfAborted();
      const videoService = createVideoService(preferences, (url, init) => globalThis.fetch(url, init));
      await videoService.testConnection(configId);
      return { connected: true };
    }
    if (kind === 'video-understand') {
      if (typeof request.modelKey !== 'string') throw new DesktopBusinessError('INVALID_MODEL_KEY');
      const customPrompt = typeof request.prompt === 'string' && request.prompt.trim() ? request.prompt : undefined;
      let prompt = customPrompt;
      if (!prompt) {
        const tpl = await (await stage.service('templates')).getTemplate('video-prompt-from-reference') as { content: string | Array<{ content: string }> };
        prompt = typeof tpl.content === 'string' ? tpl.content : tpl.content[0]?.content ?? '';
      }
      const llm = await stage.service('llm');
      handlers.signal?.throwIfAborted();
      const response = await llm.sendVideoUnderstanding(
        { prompt, video: request.video },
        request.modelKey,
      ) as { content?: string };
      const text = String(response?.content ?? '');
      return customPrompt ? text : extractReplicatedVideoPrompt(text);
    }
    if (kind === 'video') {
      const configId = (request.configId ?? request.modelKey) as string;
      const preferences = await stage.service('settings') as unknown as IPreferenceService;
      const saved = await (await stage.service('videoModels')).getConfig(configId) as VideoModelConfig;
      const effective = typeof request.modelId === 'string' ? resolveVideoConfigModel(saved, request.modelId) : saved;
      if (!effective) throw new DesktopBusinessError('MODEL_NOT_FOUND');
      const wireModel = videoWireModel(effective);
      const identity = { providerId: effective.providerId, modelId: effective.modelId, configModelId: saved.modelId, model: wireModel };
      const videoService = createVideoService(preferences, (url, init) => globalThis.fetch(url, init));
      const references = Array.isArray(request.references) ? request.references as VideoReference[] : [];
      const params = request.params && typeof request.params === 'object' && !Array.isArray(request.params)
        ? request.params as VideoParams : {};
      const taskId = await videoService.create({
        model: wireModel, modelId: effective.modelId, configModelId: saved.modelId, providerId: effective.providerId,
        capabilityMode: request.capabilityMode as VideoCapabilityMode | undefined,
        prompt: request.prompt as string, params, references, configId, baseURL: effective.baseURL,
      }, handlers.signal);
      let finished = false;
      const onAbort = () => {
        if (!finished) void videoService.cancel(taskId, configId, effective.baseURL, identity).catch(() => {});
      };
      handlers.signal?.addEventListener('abort', onAbort, { once: true });
      try {
        // A cancellation during create predates this listener and the provider task ID.
        if (handlers.signal?.aborted) onAbort();
        const delays = [200, 500, 1000, 2000];
        let attempt = 0;
        while (true) {
          handlers.signal?.throwIfAborted();
          const waitMs = delays[Math.min(attempt++, delays.length - 1)];
          await abortableDelay(waitMs, handlers.signal);
          handlers.signal?.throwIfAborted();
          const result = await videoService.query(taskId, configId, effective.baseURL, identity);
          handlers.signal?.throwIfAborted();
          if (state) state.partial = result.status;
          if (result.status === 'succeeded') {
            finished = true;
            return { taskId: result.id, status: result.status, videoUrl: result.videoUrl, expiresAt: result.expiresAt, usage: result.usage };
          }
          if (result.status === 'cancelled') {
            finished = true;
            throw new DesktopBusinessError('RUN_CANCELLED');
          }
          if (result.status === 'failed' || result.status === 'expired') {
            finished = true;
            throw new DesktopBusinessError(result.status === 'expired' ? 'VIDEO_TASK_EXPIRED' : 'VIDEO_GENERATION_FAILED');
          }
        }
      } finally {
        finished = true;
        handlers.signal?.removeEventListener('abort', onAbort);
      }
    }
    if (kind === 'image-understand') {
      if (typeof request.modelKey !== 'string') throw new DesktopBusinessError('INVALID_MODEL_KEY');
      const modelConfig = await (await stage.service('models')).getModel(request.modelKey);
      const imageUnderstanding = await stage.service('imageUnderstanding');
      handlers.signal?.throwIfAborted();
      await imageUnderstanding.understandStream({ ...request, modelConfig }, handlers);
      return undefined;
    }
    if (kind === 'evaluate') {
      const service = await stage.service('evaluation');
      handlers.signal?.throwIfAborted();
      let output: unknown;
      await service.evaluateStream(request, {
        ...handlers, onComplete: (result: unknown) => { output = result; },
      });
      if (!output) throw new DesktopBusinessError('EVALUATION_RESULT_MISSING');
      return output;
    }
    if (kind === 'image') {
      const service = await stage.service('image');
      handlers.signal?.throwIfAborted();
      return service.generate(request);
    }
    if (kind === 'test-batch') {
      const candidates = request.candidates;
      if (!Array.isArray(candidates) || candidates.length < 2 || candidates.length > 4) throw new DesktopBusinessError('INVALID_CANDIDATES');
      const results = candidates.map((_, index) => ({
        id: String(index + 1), status: 'running', output: '', reasoning: '', error: undefined as DesktopRun['error'],
      }));
      if (state) state.output = results;
      const cancel = () => {
        for (const result of results) if (result.status === 'running') result.status = 'cancelled';
      };
      handlers.signal?.addEventListener('abort', cancel, { once: true });
      if (handlers.signal?.aborted) cancel();
      try {
        await Promise.all(candidates.map(async (candidate, index) => {
          const result = results[index];
          function append(field: 'output' | 'reasoning', token: string) {
            handlers.signal?.throwIfAborted();
            if (result[field].length + token.length > 1024 * 1024) throw new DesktopBusinessError('OUTPUT_LIMIT_REACHED');
            result[field] += token;
          }
          try {
            await this.perform(stage, 'test', candidate, { ...handlers, onToken: token => append('output', token),
              onReasoningToken: token => append('reasoning', token) });
            handlers.signal?.throwIfAborted();
            result.status = 'succeeded';
          } catch (error) {
            result.status = handlers.signal?.aborted ? 'cancelled' : 'failed';
            result.error = publicBusinessError(error);
          }
        }));
        return results;
      } finally { handlers.signal?.removeEventListener('abort', cancel); }
    }
    const service = await stage.service('prompt');
    handlers.signal?.throwIfAborted();
    if (kind === 'optimize') await service.optimizePromptStream(request, handlers);
    else if (kind === 'optimize-message') await service.optimizeMessageStream(request, handlers);
    else if (kind === 'test-conversation') await service.testCustomConversationStream(request, handlers);
    else if (kind === 'test') await service.testPromptStream(request.systemPrompt ?? '', request.userPrompt ?? '', request.modelKey, handlers, request.inputImages);
    else if (kind === 'iterate') await service.iteratePromptStream(request.originalPrompt, request.lastOptimizedPrompt,
      request.iterateInput, request.modelKey, handlers, request.templateId, request.contextData);
    else throw new DesktopBusinessError('INVALID_RUN_KIND');
    return undefined;
  }

  private async reconcile(state: DesktopRun, persist: boolean): Promise<DesktopRun> {
    if (state.status !== 'running' || state.ownerId === this.owner.id || !await this.owner.isGone(state.ownerId)) return state;
    const error = publicBusinessError(new DesktopBusinessError('RUN_INTERRUPTED'));
    if (!persist) return { ...state, status: 'interrupted', error, updatedAt: state.updatedAt + 1 };
    return this.repository.interrupt(state.id, state.ownerId, error);
  }

  async list(persist: boolean): Promise<DesktopRun[]> {
    const runs = await this.archive.list();
    return Promise.all(runs.map(run => this.reconcile(run, persist)));
  }

  async delete(id: string, expectedUpdatedAt: number): Promise<void> {
    const state = (await this.repository.list()).find(run => run.id === id);
    if (state?.status === 'running') {
      const current = await this.reconcile(state, true);
      if (current.status === 'interrupted' && expectedUpdatedAt === state.updatedAt && current.updatedAt === state.updatedAt + 1) {
        expectedUpdatedAt = current.updatedAt;
      }
    }
    await this.archive.delete(id, expectedUpdatedAt);
  }

  async get(id: string, recover = true): Promise<DesktopRun> {
    const state = await this.reconcile(this.active.get(id)?.state ?? await this.archive.get(id), recover);
    const output = structuredClone(state);
    if (output.status === 'succeeded' && output.output === undefined) output.output = output.partial;
    return output;
  }

  async cancel(id: string): Promise<DesktopRun> {
    const run = await this.get(id);
    if (run.status !== 'running') return run;
    let stored: DesktopRun;
    try {
      stored = await this.repository.update(id, current =>
        current.status === 'running' && !current.cancelRequested ? { cancelRequested: true } : null);
    } catch (error) {
      if (!(error instanceof DesktopRunRepositoryError) || error.code !== 'RUN_STORE_FULL') throw error;
      // Drop the two empty stream fields so cancelRequested still fits at the 32 MiB limit.
      stored = await this.repository.update(id, current =>
        current.status === 'running' && !current.cancelRequested
          ? { cancelRequested: true, partial: undefined, reasoning: undefined }
          : null, { allowOverLimit: true });
    }
    if (stored.status === 'running') this.active.get(id)?.controller.abort(new DesktopBusinessError('RUN_CANCELLED'));
    return this.get(id);
  }

  async save(id: string, target: 'archive' | 'history' = 'archive'): Promise<DesktopRun> {
    const run = await this.get(id);
    if (run.status === 'running') throw new DesktopBusinessError('RUN_ACTIVE');
    if (target === 'history') {
      if (run.historyChainId) return run;
      if (run.status !== 'succeeded' || typeof run.output !== 'string' ||
        !['optimize', 'optimize-message', 'iterate'].includes(run.kind)) throw new DesktopBusinessError('RUN_NOT_HISTORY_COMPATIBLE');
      const stage = new BusinessStage(new Map(await this.provider.getAllEntries()));
      // A peer may have saved this run between get() and the history snapshot.
      const stagedRuns = createDesktopRunRepository(stage);
      const current = await stagedRuns.get(id);
      if (current.historyChainId) return current;
      if (current.status !== run.status) throw new DesktopBusinessError('REVISION_CONFLICT');
      const input = (run.input as { request: Record<string, unknown> }).request;
      const templateId = typeof input.templateId === 'string' ? input.templateId : '';
      let recordType: PromptRecordType = run.kind === 'optimize-message'
        ? 'conversationMessageOptimize'
        : input.optimizationMode === 'user' ? 'userOptimize' : 'optimize';
      if (templateId) {
        try {
          const tpl = await (await stage.service('templates')).getTemplate(templateId) as { metadata?: { templateType?: string } };
          const tplType = tpl?.metadata?.templateType;
          if (tplType === 'videoOptimize' || tplType === 'videoIterate') recordType = 'videoOptimize';
          else if (tplType === 'text2imageOptimize') recordType = 'text2imageOptimize';
          else if (tplType === 'image2imageOptimize') recordType = 'image2imageOptimize';
          else if (tplType === 'multiimageOptimize') recordType = 'multiimageOptimize';
          else if (tplType === 'imageIterate') recordType = 'imageOptimize';
          else if (tplType === 'contextUserOptimize') recordType = 'contextUserOptimize';
          else if (tplType === 'conversationMessageOptimize') recordType = 'conversationMessageOptimize';
        } catch { /* Fallback to optimizationMode when template is no longer present. */ }
      }
      const chain = await (await stage.service('history')).createNewChain({
        id: randomUUID(), originalPrompt: sourcePrompt(run.kind, input) ?? '', optimizedPrompt: run.output,
        type: recordType, timestamp: Date.now(),
        modelKey: input.modelKey, templateId, metadata: { desktopRunId: run.id },
      }) as { chainId: string };
      const saved = await stagedRuns.update(id, { saved: true, historyChainId: chain.chainId });
      try {
        await stage.commit(this.provider);
      } catch (error) {
        // If another save won after the snapshot, return its committed chain.
        // Changes to other runs or history still require a fresh request.
        if (error instanceof DesktopBusinessError && error.code === 'REVISION_CONFLICT') {
          const winner = (await this.repository.list()).find(item => item.id === id && !item.deleted);
          if (winner?.historyChainId) return winner;
        }
        throw error;
      }
      return saved;
    }
    if (run.saved) return run;
    return this.repository.update(id, current => {
      if (current.status === 'running') throw new DesktopBusinessError('RUN_ACTIVE');
      if (current.saved) return null;
      return { saved: true, input: redactConfiguration(current.input) };
    });
  }

  async close(): Promise<void> {
    this.closing = true;
    const runs = [...this.active.values()];
    for (const run of runs) run.controller.abort(new DesktopBusinessError('SOURCE_CLOSING'));
    await Promise.all(runs.map(run => run.task));
  }
}
