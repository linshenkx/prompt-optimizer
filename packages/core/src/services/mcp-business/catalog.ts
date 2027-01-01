import { DesktopRunRepositoryError } from '../desktop-runs/repository';
import { AssetReadError } from '../asset-reader/validation';

export interface BusinessOperation {
  domain: string;
  operation: string;
  access: 'read' | 'write';
  arguments: string[];
  minimum: number;
}

const definitions: Record<string, Record<string, [string, ...string[]]>> = {
  favorites: {
    getFavorites: ['read', 'options?'], getFavorite: ['read', 'id'], searchFavorites: ['read', 'keyword', 'options?'],
    getCategories: ['read'], getStats: ['read'], getAllTags: ['read'], getCategoryUsage: ['read', 'categoryId'],
    exportFavorites: ['read', 'ids?'],
    validateImportData: ['read', 'data', 'options?'],
    addFavorite: ['write', 'favorite'], updateFavorite: ['write', 'id', 'updates'],
    setFavoritePromptAssetCurrentVersion: ['write', 'id', 'versionId'],
    deleteFavoritePromptAssetVersion: ['write', 'id', 'versionId'], deleteFavorite: ['write', 'id'],
    deleteFavorites: ['write', 'ids'], incrementUseCount: ['write', 'id'],
    addCategory: ['write', 'category'], updateCategory: ['write', 'id', 'updates'], deleteCategory: ['write', 'id'],
    reorderCategories: ['write', 'categoryIds'], addTag: ['write', 'tag'], renameTag: ['write', 'oldTag', 'newTag'],
    mergeTags: ['write', 'sourceTags', 'targetTag'], deleteTag: ['write', 'tag'],
    importFavorites: ['write', 'data', 'options?'],
  },
  templates: {
    listTemplates: ['read'], getTemplate: ['read', 'id'], listTemplatesByType: ['read', 'type'],
    exportTemplate: ['read', 'id'], getCurrentBuiltinTemplateLanguage: ['read'], getSupportedBuiltinTemplateLanguages: ['read'],
    saveTemplate: ['write', 'template'], deleteTemplate: ['write', 'id'], importTemplate: ['write', 'jsonString'],
    changeBuiltinTemplateLanguage: ['write', 'language'],
  },
  models: {
    getAllModels: ['read'], getEnabledModels: ['read'], getModel: ['read', 'key'],
    addModel: ['write', 'key', 'config'], updateModel: ['write', 'key', 'config'], deleteModel: ['write', 'key'],
    enableModel: ['write', 'key'], disableModel: ['write', 'key'],
  },
  imageModels: {
    getAllConfigs: ['read'], getEnabledConfigs: ['read'], getConfig: ['read', 'id'],
    addConfig: ['write', 'config'], updateConfig: ['write', 'id', 'updates'], deleteConfig: ['write', 'id'],
  },
  videoModels: {
    getAllConfigs: ['read'], getEnabledConfigs: ['read'], getConfig: ['read', 'id'],
    estimateCost: ['read', 'id', 'options?'],
    addConfig: ['write', 'config'], updateConfig: ['write', 'id', 'updates'],
    setEnabled: ['write', 'id', 'enabled'], deleteConfig: ['write', 'id'],
  },
  providerConnections: {
    listConnections: ['read'], getConnection: ['read', 'id'],
    saveConnection: ['write', 'connection'], setConnectionEnabled: ['write', 'id', 'enabled'],
    deleteConnection: ['write', 'id'], cloneConnection: ['write', 'id', 'nextName?'],
  },
  contexts: {
    list: ['read'], get: ['read', 'id'], getCurrentId: ['read'], exportAll: ['read'],
    create: ['write', 'meta?'], duplicate: ['write', 'id', 'options?'], rename: ['write', 'id', 'title'],
    save: ['write', 'context'], update: ['write', 'id', 'patch'], remove: ['write', 'id'],
    setCurrentId: ['write', 'id'], importAll: ['write', 'bundle', 'mode'],
  },
  history: {
    getRecords: ['read'], getRecord: ['read', 'id'], getAllChains: ['read'], getChain: ['read', 'chainId'],
    getIterationChain: ['read', 'recordId'], addRecord: ['write', 'record'], createNewChain: ['write', 'params'],
    addIteration: ['write', 'params'], deleteRecord: ['write', 'id'], deleteChain: ['write', 'chainId'], clearHistory: ['write'],
  },
  settings: {
    get: ['read', 'key', 'defaultValue'], getAll: ['read'], keys: ['read'], exportData: ['read'],
    set: ['write', 'key', 'value'], delete: ['write', 'key'], importData: ['write', 'data'],
  },
  variables: {
    list: ['read'], get: ['read', 'name'], set: ['write', 'name', 'value'], delete: ['write', 'name'],
  },
  workspaces: {
    exportData: ['read'], validateData: ['read', 'data'], importData: ['write', 'data'],
  },
  providers: {
    getAllProviders: ['read'], getProvider: ['read', 'id'], getStaticModels: ['read', 'providerId'],
  },
  imageProviders: {
    getAllProviders: ['read'], getProvider: ['read', 'id'], getStaticModels: ['read', 'providerId'],
  },
  videoProviders: {
    getAllProviders: ['read'], getProvider: ['read', 'id'], getStaticModels: ['read', 'providerId'],
  },
  data: {
    exportAllData: ['read'], validateImportData: ['read', 'dataString'], importAllData: ['write', 'dataString'],
  },
};

export const businessOperations: BusinessOperation[] = Object.entries(definitions).flatMap(([domain, operations]) =>
  Object.entries(operations).map(([operation, [access, ...parameters]]) => ({
    domain, operation, access: access as 'read' | 'write', arguments: parameters,
    minimum: parameters.filter(parameter => !parameter.endsWith('?')).length,
  })));

export class DesktopBusinessError extends Error {
  constructor(readonly code: string) { super(`Product operation failed (${code}).`); }
}

export function assertJson(value: unknown, depth = 0, budget = { remaining: 100_000 }): void {
  if (depth > 48 || --budget.remaining < 0) throw new DesktopBusinessError('INVALID_INPUT');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (Array.isArray(value)) { for (const item of value) assertJson(item, depth + 1, budget); return; }
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw new DesktopBusinessError('INVALID_INPUT');
  }
  for (const [key, item] of Object.entries(value)) {
    if (['__proto__', 'constructor', 'prototype'].includes(key)) throw new DesktopBusinessError('INVALID_INPUT');
    assertJson(item, depth + 1, budget);
  }
}

export const BUSINESS_ERROR_HINTS: Readonly<Record<string, string>> = {
  REVISION_CONFLICT: 'Source data or run state changed concurrently. Re-query po_query (or po_runs_get for po_runs_delete) for the latest revision/updatedAt and retry with a new requestKey.',
  REQUEST_KEY_REUSED: 'requestKey was already used with different arguments. Generate a fresh requestKey for a new request.',
  DESKTOP_STATE_IN_USE: 'Close the open Prompt Optimizer desktop window before directly mutating workspaces, settings, variables, or data.',
  DESKTOP_RENDERER_REQUIRED: 'po_resources requires the Prompt Optimizer desktop window (or authorized browser tab) to be open.',
  INVALID_MODEL_KEY: 'Missing or invalid model identifier. Check po_catalog.runContracts for the required field name (modelKey, evaluationModelKey, extractionModelKey, generationModelKey, or configId).',
  MODEL_NOT_CONFIGURED: 'Selected model configuration does not exist in this source. Inspect models, imageModels, or videoModels with po_query.',
  MODEL_NOT_FOUND: 'Requested model or preset was not found for this configuration.',
  MODEL_DISABLED: 'Selected model configuration is disabled. Enable it first or select an enabled configuration.',
  MODEL_IN_USE: 'Selected video model configuration has an active pending task and cannot be modified or removed yet.',
  MODEL_ALREADY_EXISTS: 'A configuration with this id already exists. Use updateConfig instead of addConfig.',
  INVALID_MODEL_CONFIG: 'Model configuration is invalid. Check providerId, modelId, and baseURL against po_query on videoProviders.',
  SUBSCRIPTION_AUTH_UNAVAILABLE: 'Desktop ChatGPT subscription connections require the interactive desktop app session and cannot run in standalone MCP; select an API-key model configuration.',
  MISSING_VARIABLES: 'Prompt contains unresolved {{variable}} placeholders. Pass string values for all placeholders in request.variables.',
  INVALID_ARGUMENTS: 'Positional arguments array does not match the operation signature. Check po_catalog for required and optional arguments.',
  USE_WORKSPACE_OPERATIONS: 'Workspace session keys must be read or imported through domain "workspaces", not "settings".',
  INVALID_VIDEO_INPUT: 'Invalid video input. Provide { kind: "url", url: "https://..." } or { kind: "inline", mimeType: "video/...", data: "<base64>" }.',
  VIDEO_GENERATION_FAILED: 'Remote video generation task failed.',
  VIDEO_TASK_EXPIRED: 'Remote video generation task expired before completion.',
};

export function publicBusinessError(error: unknown): { code: string; message: string } {
  const code = error instanceof DesktopBusinessError || error instanceof DesktopRunRepositoryError || error instanceof AssetReadError ? error.code : 'BUSINESS_OPERATION_FAILED';
  return { code, message: BUSINESS_ERROR_HINTS[code] ?? `Product operation failed (${code}).` };
}
