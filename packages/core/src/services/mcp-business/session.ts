import { hashText } from '../../utils/portable-crypto';
import { createReadonlyAssetReader } from '../asset-reader/reader';
import { DesktopBusinessError, businessOperations } from './catalog';
import { ProductRuns, runKinds, type RunInput } from './runs';
import { BusinessStage, snapshotRevision, redactConfiguration, type BusinessStorage } from './services';

const runContracts: Record<typeof runKinds[number], {
  modelKeyField: string;
  required: string[];
  optional: string[];
  notes?: string;
}> = {
  optimize: { modelKeyField: 'modelKey', required: ['targetPrompt', 'optimizationMode', 'modelKey'], optional: ['templateId', 'inputImages', 'contextMode', 'advancedContext'], notes: 'optimizationMode is "system" or "user"; targetPrompt can come from source or inputRunId.' },
  'optimize-message': { modelKeyField: 'modelKey', required: ['selectedMessageId', 'messages', 'modelKey'], optional: ['templateId', 'contextMode', 'variables', 'tools'] },
  iterate: { modelKeyField: 'modelKey', required: ['originalPrompt', 'lastOptimizedPrompt', 'iterateInput', 'modelKey', 'templateId'], optional: ['contextData'], notes: 'originalPrompt and lastOptimizedPrompt can be populated from inputRunId.' },
  test: { modelKeyField: 'modelKey', required: ['modelKey'], optional: ['systemPrompt', 'userPrompt', 'inputImages', 'variables'], notes: 'Pass systemPrompt/userPrompt directly or via source/inputRunId + promptField.' },
  'test-conversation': { modelKeyField: 'modelKey', required: ['modelKey', 'messages', 'variables'], optional: ['tools', 'contextMode'] },
  'test-batch': { modelKeyField: 'candidates[].modelKey', required: ['candidates'], optional: [], notes: '2-4 test candidates; each has modelKey, systemPrompt/userPrompt, optional variables/source/promptField.' },
  evaluate: { modelKeyField: 'evaluationModelKey', required: ['type', 'evaluationModelKey', 'mode'], optional: ['target', 'testCase', 'snapshot'], notes: 'target/testCase/snapshot can be populated from inputRunId.' },
  'extract-variables': { modelKeyField: 'extractionModelKey', required: ['promptContent', 'extractionModelKey'], optional: ['existingVariableNames'] },
  'generate-variable-values': { modelKeyField: 'generationModelKey', required: ['promptContent', 'variables', 'generationModelKey'], optional: ['contextVariables'] },
  'model-list': { modelKeyField: 'modelKey', required: ['modelKey'], optional: [] },
  'model-test': { modelKeyField: 'modelKey', required: ['modelKey'], optional: [] },
  'image-model-list': { modelKeyField: 'modelKey', required: ['modelKey'], optional: ['configId'], notes: 'Accepts saved image config ID in modelKey or configId.' },
  'image-model-test': { modelKeyField: 'modelKey', required: ['modelKey'], optional: ['configId'], notes: 'Accepts saved image config ID in modelKey or configId.' },
  image: { modelKeyField: 'configId', required: ['prompt', 'configId'], optional: ['modelKey', 'inputImage', 'inputImages', 'modelId'], notes: 'Accepts saved image config ID in configId or modelKey; prompt can come from source or inputRunId.' },
  'image-understand': { modelKeyField: 'modelKey', required: ['modelKey'], optional: ['prompt', 'inputImages', 'images'] },
  'video-model-test': { modelKeyField: 'configId', required: ['configId'], optional: ['modelKey'], notes: 'Accepts saved video config ID in configId or modelKey.' },
  'video-understand': { modelKeyField: 'modelKey', required: ['modelKey', 'video'], optional: ['prompt'], notes: 'video is { kind: "url", url } or { kind: "inline", mimeType, data }. Omit prompt to use the built-in video-prompt-from-reference template.' },
  video: { modelKeyField: 'configId', required: ['prompt', 'configId'], optional: ['modelKey', 'modelId', 'capabilityMode', 'params', 'references'], notes: 'Submits one paid generation job without auto-retry and polls until terminal; returns temporary videoUrl/expiresAt/usage. Prompt can come from source or inputRunId. Default timeout is 300000ms.' },
};

export function productBusinessCatalog(domain?: unknown) {
  return {
    operations: businessOperations.filter(item => !domain || item.domain === domain),
    assets: { domain: 'assets', operations: ['listAssets(options?)', 'listAssetVersions(selection, options?)', 'getAssetVersion(selection)'] },
    runKinds,
    runContracts,
    runInput: 'request uses the existing product service request; see runContracts for exact required/optional fields and modelKeyField per kind. source optionally selects favoriteId/assetId/versionId/expectedRevision. inputRunId chains text output into test, optimize, iterate, evaluate, image, or video. For test-batch saved versions pass asset revision in candidate.source.expectedRevision independently of the query revision for po_runs_start.',
  };
}

function replayMutation(value: string, signature: string): unknown {
  const receipt = JSON.parse(value) as { signature: string; result: unknown };
  if (receipt.signature !== signature) throw new DesktopBusinessError('REQUEST_KEY_REUSED');
  return receipt.result;
}

export function createProductBusiness(storage: BusinessStorage, sourceId: string, options: {
  owner: { id: string; isGone(id: string): boolean | Promise<boolean> };
  revisionKey?: Promise<CryptoKey>;
  beforeMutation?: (domain: string) => Promise<void>;
  assertActive?: () => void;
  guardedStorageKeys?: readonly string[];
}) {
  const revisionKeys = {
    revisionKey: options.revisionKey ?? globalThis.crypto.subtle?.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign']),
    portableRevisionKey: globalThis.crypto.getRandomValues(new Uint8Array(32)),
  };
  const runs = new ProductRuns(storage, sourceId, options.owner, revisionKeys);
  const withRunId = <T extends { id: string }>(run: T): T & { runId: string } => ({ ...run, runId: run.id });
  async function call(name: string, args: Record<string, unknown>, readOnly = false): Promise<unknown> {
    options.assertActive?.();
    if (name === 'po_runs_get') return withRunId(await runs.get(args.runId as string, !readOnly));
    if (name === 'po_runs_cancel') return withRunId(await runs.cancel(args.runId as string));
    if (name === 'po_runs_save') {
      if (args.target !== undefined && !['archive', 'history'].includes(args.target as string)) throw new DesktopBusinessError('INVALID_INPUT');
      return withRunId(await runs.save(args.runId as string, args.target as 'archive' | 'history' | undefined));
    }
    if (name === 'po_runs_delete') {
      if (!Number.isSafeInteger(args.expectedUpdatedAt) || (args.expectedUpdatedAt as number) < 0) throw new DesktopBusinessError('INVALID_INPUT');
      await runs.delete(args.runId as string, args.expectedUpdatedAt as number); return { deleted: true };
    }
    if (name === 'po_runs_list') return { runs: (await runs.list(!readOnly)).filter(run => !run.deleted && (!args.savedOnly || run.saved))
      .map(({ id, kind, status, createdAt, updatedAt, saved }) => ({ id, runId: id, kind, status, createdAt, updatedAt, saved })) };
    const snapshot = new Map(await storage.getAllEntries());
    const revision = snapshotRevision(snapshot, sourceId);
    const stage = new BusinessStage(snapshot);
    const parameters = args.arguments ?? [];
    if (!Array.isArray(parameters)) throw new DesktopBusinessError('INVALID_ARGUMENTS');
    if (name === 'po_desktop_query') {
      let result;
      if (args.domain === 'assets') {
        const reader = createReadonlyAssetReader(stage, { sourceId, sourceEpoch: 'business-v1' }, revisionKeys);
        if (!['listAssets', 'listAssetVersions', 'getAssetVersion'].includes(args.operation as string)) throw new DesktopBusinessError('UNKNOWN_OPERATION');
        result = await (reader[args.operation as keyof typeof reader] as (...values: unknown[]) => unknown)(...parameters);
      } else result = await stage.invoke(args.domain as string, args.operation as string, parameters, 'read');
      if (args.domain === 'models') {
        // Imported configurations can carry arbitrary private fields outside TextModelConfig.
        const fields = ['id', 'name', 'enabled', 'activationState', 'providerId', 'modelId', 'providerMeta', 'modelMeta',
          'connectionConfig', 'paramOverrides', 'customParamOverrides'];
        const publicModel = (value: unknown) => value && typeof value === 'object'
          ? Object.fromEntries(Object.entries(value).filter(([key]) => fields.includes(key))) : value;
        result = Array.isArray(result) ? result.map(publicModel) : publicModel(result);
      }
      if (args.domain === 'settings' && args.operation === 'get' && typeof parameters[0] === 'string') {
        result = (redactConfiguration({ [parameters[0]]: result }) as Record<string, unknown>)[parameters[0]];
      }
      if (['models', 'imageModels', 'videoModels', 'settings', 'data'].includes(args.domain as string)) {
        result = typeof result === 'string' && args.domain === 'data'
          ? JSON.stringify(redactConfiguration(JSON.parse(result))) : redactConfiguration(result);
      }
      return { revision, result };
    }
    if (name === 'po_data_export_file') {
      if (args.includeCredentials !== true) throw new DesktopBusinessError('INVALID_INPUT');
      const data = await stage.invoke('data', 'exportAllData', [], 'read');
      return { data };
    }
    const signature = hashText(JSON.stringify({ domain: args.domain, operation: args.operation, parameters }));
    const receiptKey = 'mcp:receipt:' + hashText(args.requestKey as string);
    if (name === 'po_desktop_mutate') {
      const previous = snapshot.get(receiptKey);
      if (previous) return replayMutation(previous, signature);
    }
    if (name === 'po_runs_start') {
      const previous = (await runs.repository.list()).find(run => run.requestKey === args.requestKey);
      if (!previous && revision !== args.expectedRevision) throw new DesktopBusinessError('REVISION_CONFLICT');
      return withRunId(await runs.start(args.input as unknown as RunInput, args.requestKey as string, snapshot));
    }
    if (revision !== args.expectedRevision) throw new DesktopBusinessError('REVISION_CONFLICT');
    await options.beforeMutation?.(args.domain as string);
    for (const key of options.guardedStorageKeys ?? []) await stage.getItem(key);
    options.assertActive?.();
    if (name !== 'po_desktop_mutate') throw new DesktopBusinessError('UNKNOWN_TOOL');
    const result = redactConfiguration(await stage.invoke(args.domain as string, args.operation as string, parameters, 'write'));
    const response = { revision: snapshotRevision(stage.values, sourceId), result };
    options.assertActive?.();
    try {
      await stage.commit(storage, { key: receiptKey, value: JSON.stringify({ signature, result: response }) }, options.assertActive);
    } catch (error) {
      // A peer can commit this key after our snapshot. The stage checks
      // observed values before the receipt, so either check can fail first.
      if (error instanceof DesktopBusinessError && (error.code === 'REVISION_CONFLICT' || error.code === 'REQUEST_ALREADY_COMMITTED')) {
        const committed = await storage.getItem(receiptKey);
        if (committed) return replayMutation(committed, signature);
      }
      throw error;
    }
    return response;
  }
  return { call, close: () => runs.close() };
}
