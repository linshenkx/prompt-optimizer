/*
 * Prompt Optimizer - AI提示词优化工具
 * Copyright (C) 2025 linshenkx
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published
 * by the Free Software Foundation, version 3 of the License.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program. If not, see <https://www.gnu.org/licenses/>.
 */

// Core package entry point

export * from './services/arena/types'
export * from './services/model/runtime-selection'

// 导出模板相关
export { TemplateManager, createTemplateManager } from './services/template/manager'
export { TemplateProcessor } from './services/template/processor'
export { TemplateLanguageService, createTemplateLanguageService } from './services/template/languageService'
export type { BuiltinTemplateLanguage, ITemplateLanguageService } from './services/template/languageService'
export * from './services/template/types'
export { StaticLoader } from './services/template/static-loader'
export * from './services/template/errors'
export { ElectronTemplateManagerProxy } from './services/template/electron-proxy'
export { ElectronTemplateLanguageServiceProxy } from './services/template/electron-language-proxy'
export { ALL_TEMPLATES } from './services/template/default-templates'

// 导出历史记录相关
export { HistoryManager, createHistoryManager } from './services/history/manager'
export * from './services/history/types'
export * from './services/history/errors'
export { ElectronHistoryManagerProxy } from './services/history/electron-proxy'

// 导出LLM服务相关
export type {
  ILLMService,
  VideoUnderstandingRequest,
  VideoUnderstandingSource,
  Message,
  StreamHandlers,
  LLMResponse,
  LLMTokenUsage,
  ModelInfo,
  ModelOption,
  ITextAdapterRegistry,
  ITextProviderAdapter,
  TextProvider,
  TextModel,
  ConnectionSchema
} from './services/llm/types'
export { LLMService, createLLMService } from './services/llm/service'
export { TextAdapterRegistry, createTextAdapterRegistry } from './services/llm/adapters/registry'
export { CHATGPT_SUBSCRIPTION_PROVIDER } from './services/llm/adapters/chatgpt-subscription-adapter'
export {
  CHROME_BUILT_IN_MODEL_ID,
  CHROME_BUILT_IN_AUTO_ENABLE_SOURCE,
  CHROME_BUILT_IN_PROVIDER_ID,
  canAutoEnableChromeBuiltInConfig,
  checkChromeBuiltInAvailability,
  markChromeBuiltInAutoEnabled,
  markChromeBuiltInUserConfigured,
  prepareChromeBuiltInModel
} from './services/llm/chrome-built-in'
export type {
  ChromeBuiltInAvailability,
  ChromeBuiltInDownloadProgress,
  ChromeLanguageModelLanguageOptions,
  ChromeBuiltInStatus
} from './services/llm/chrome-built-in'
export { ElectronLLMProxy } from './services/llm/electron-proxy'
export * from './services/llm/errors'

// 导出模型管理相关
export { ModelManager, createModelManager } from './services/model/manager'
export * from './services/model/types'
export * from './services/model/defaults'
export * from './services/model/metadata-resolver'
export * from './services/model/selection'
export * from './services/model/parameter-schema'
export * from './services/model/parameter-utils'
export * from './services/model/advancedParameterDefinitions'
export { ElectronModelManagerProxy } from './services/model/electron-proxy'
export { ElectronConfigManager, isElectronRenderer } from './services/model/electron-config'

// 导出图像模型管理与服务
export { ImageModelManager, createImageModelManager } from './services/image-model/manager'
export { ImageService, createImageService } from './services/image/service'
export { ImageAdapterRegistry as _ImageAdapterRegistry, createImageAdapterRegistry } from './services/image/adapters/registry'
export { ElectronImageServiceProxy, ElectronImageModelManagerProxy } from './services/image/electron-proxy'
// 导出图像服务类型,将 ConnectionSchema 重命名为 ImageConnectionSchema 避免与 model/types 中的 ConnectionSchema 冲突
export type {
  ImageProvider,
  ImageModel,
  ImageRequest,
  Text2ImageRequest,
  Image2ImageRequest,
  MultiImageRequest,
  MultiImageGenerationRequest,
  ImageResult,
  ImageResultItem,
  ImageProgressHandlers,
  ImageModelConfig,
  ImageModelConfigInput,
  IImageModelManager,
  IImageProviderAdapter,
  IImageAdapterRegistry,
  IImageService,
  ConnectionSchema as ImageConnectionSchema,
  ImageParameterDefinition,
  ImageMetadata,
  ImageRef,
  FullImageData,
  ImageStorageConfig,
  IImageStorageService,
  ImageInputRef,
  ImageInputConverter,
  ImageInputCompatibilityOptions,
} from './services/image/types'
// 导出图像存储相关函数和类型
export { isImageRef, createImageRef } from './services/image/types'
export {
  DEFAULT_IMAGE_INPUT_POLICY,
  estimateBase64Bytes,
  normalizeImageMimeType,
} from './services/image/input-normalizer'
export { ImageStorageService, createImageStorageService } from './services/image/storage'

// 导出存储相关
export * from './services/storage/types'
export { StorageFactory } from './services/storage/factory'
export { DexieStorageProvider } from './services/storage/dexieStorageProvider'
export { LocalStorageProvider } from './services/storage/localStorageProvider'
export { MemoryStorageProvider } from './services/storage/memoryStorageProvider'
export { FileStorageProvider } from './services/storage/fileStorageProvider'
export {
  runStorageStartupSafetyCheck,
  writeStartupRepairReport,
  STARTUP_REPAIR_REPORT_PREFERENCE_KEY,
  STARTUP_REPAIR_REPORT_STORAGE_KEY,
} from './services/storage/startup-safety-check'
export type {
  StartupRepairAction,
  StartupRepairReport,
} from './services/storage/startup-safety-check'

// 导出提示词服务相关
export { PromptService } from './services/prompt/service'
export { createPromptService } from './services/prompt/factory'
export * from './services/prompt/types'
export { ElectronPromptServiceProxy } from './services/prompt/electron-proxy'
export * from './services/prompt/errors'

// 导出标准提示词领域模型
export * from './services/prompt-model'

// 导出视频提示词规格（schema 与容错解析）
export * from './services/video-model/manager'
export * from './services/video-model/catalog'
export * from './services/video/types'
export * from './services/video/adapter'
export * from './services/video/registry'
export * from './services/video/params'
export * from './services/video/service'
export * from './services/video/seedance'
export * from './services/video/session'
export * from './services/video/adapters/siliconflow'
export * from './services/video/adapters/dashscope'
export * from './services/video/adapters/gemini'
export * from './services/video/adapters/fal'
export * from './services/fal/queue'
export { VolcengineArkAdapter } from './services/llm/adapters/volcengine-ark-adapter'
export { OpenAICompatibleImageAdapter } from './services/image/adapters/openai-compatible'
export { FalImageAdapter } from './services/image/adapters/fal'

// 导出对比服务相关
export { CompareService, createCompareService } from './services/compare/service'
export type { ICompareService } from './services/compare/types'
export * from './services/compare/types'
export * from './services/compare/errors'

// 导出数据管理相关
export { DataManager, createDataManager } from './services/data/manager'
export { WorkspaceSessionTransfer } from './services/data/workspace-session-transfer'
export { createRunArchive } from './services/desktop-runs/archive'
export { createDesktopRunRepository, DesktopRunRepositoryError, DESKTOP_RUNS_KEY } from './services/desktop-runs/repository'
export type { DesktopRun, DesktopRunStatus, DesktopRunRepository } from './services/desktop-runs/repository'
export type { IDataManager } from './services/data/manager'
export { ElectronDataManagerProxy } from './services/data/electron-proxy'

// 导出偏好设置服务相关
export * from './services/preference/types'
export { GLOBAL_SETTINGS_STORAGE_KEY } from './services/preference/global-settings'
export type { GlobalSettingsSnapshot } from './services/preference/global-settings'
export { ElectronPreferenceServiceProxy } from './services/preference/electron-proxy'
export { PreferenceService, createPreferenceService } from './services/preference/service'

// 导出环境检测工具
export {
  isRunningInElectron,
  isElectronApiReady,
  waitForElectronApi,
  isBrowser,
  isDevelopment,
  getEnvVar,
  DEFAULT_VITE_ENV,
  getDefaultEnvVar,
  scanCustomModelEnvVars,
  clearCustomModelEnvCache,
  CUSTOM_API_PATTERN,
  SUFFIX_PATTERN,
  MAX_SUFFIX_LENGTH
} from './utils/environment'
export type { CustomModelEnvConfig, ValidatedCustomModelEnvConfig, ValidationResult } from './utils/environment'
export {
  normalizeCustomRequestHeaders,
  validateCustomRequestHeaders
} from './utils/custom-request-headers'
export type {
  CustomRequestHeaders,
  CustomRequestHeaderInput,
  CustomRequestHeaderValidationError,
  CustomRequestHeaderValidationResult
} from './utils/custom-request-headers'
export type { LLMValidationResult, ValidationError, ValidationWarning } from './services/model/validation'
export { validateCustomModelConfig } from './utils/environment'

// 导出IPC序列化工具
export { safeSerializeForIPC, debugIPCSerializability, safeSerializeArgs } from './utils/ipc-serialization'
export {
  extractCodeFences,
  extractJsonFence,
  findBalancedJsonEnd,
  extractBalancedJson,
  parseModelJsonObject,
  isPlainObject,
} from './utils/json-response'
export type { CodeFenceBlock, ExtractJsonFenceOptions } from './utils/json-response'
export {
  extractRawLLMText,
  parseStructuredJson,
} from './utils/structured-llm'
export type {
  RawLLMTextOutput,
  ParseStructuredJsonOptions,
} from './utils/structured-llm'
export { applyPatchOperationsToText } from './utils/patch-plan'
export * from './utils/prompt-variables'
export { VARIABLE_VALIDATION, getVariableNameValidationError, isReservedVariableName } from './utils/variable-validation'
export type { ReservedVariableName, VariableNameValidationError } from './utils/variable-validation'
export type { ApplyPatchResult, ApplyPatchReportItem, ApplyPatchStatus } from './utils/patch-plan'

// 导出存储键常量
export {
  CORE_SERVICE_KEYS,
  UI_SETTINGS_KEYS,
  TEMPLATE_SELECTION_KEYS,
  IMAGE_MODE_KEYS,
  FUNCTION_MODEL_KEYS,
  getModeModelKey,
  ALL_STORAGE_KEYS,
  ALL_STORAGE_KEYS_ARRAY,
  VIDEO_CREATE_SESSION_KEY
} from './constants/storage-keys'
export type {
  CoreServiceKey,
  UISettingsKey,
  TemplateSelectionKey,
  ImageModeKey,
  FunctionModelKey,
  StorageKey
} from './constants/storage-keys'

// UI function-mode types are defined alongside prompt service types.
export type { FunctionMode } from './services/prompt/types'

// Export error codes for internationalization | 导出错误代码用于国际化
export {
  ERROR_CODES,
  EVALUATION_ERROR_CODES,
  LLM_ERROR_CODES,
  HISTORY_ERROR_CODES,
  COMPARE_ERROR_CODES,
  STORAGE_ERROR_CODES,
  MODEL_ERROR_CODES,
  TEMPLATE_ERROR_CODES,
  CONTEXT_ERROR_CODES,
  PROMPT_ERROR_CODES,
  VARIABLE_EXTRACTION_ERROR_CODES,
  VARIABLE_VALUE_GENERATION_ERROR_CODES,
  FAVORITE_ERROR_CODES,
  IMAGE_ERROR_CODES,
  IMPORT_EXPORT_ERROR_CODES,
  DATA_ERROR_CODES,
  CORE_ERROR_CODES,
} from './constants/error-codes'
export type { ErrorCode } from './constants/error-codes'

// 导出上下文相关
export * from './services/context/types'
export { createContextRepo } from './services/context/repo'
export { ElectronContextRepoProxy } from './services/context/electron-proxy'
export * from './services/context/constants'

// 导出收藏管理相关
export { FavoriteManager } from './services/favorite/manager'
export { FavoriteManagerElectronProxy } from './services/favorite/electron-proxy'
export { TagTypeConverter } from './services/favorite/type-converter'
export {
  FAVORITE_ITEM_HARD_LIMIT_BYTES,
  FAVORITES_SOFT_LIMIT_BYTES,
  FAVORITES_HARD_LIMIT_BYTES,
  INLINE_IMAGE_DATA_URL_RE,
  assertFavoriteMetadataHasNoInlineImages,
  assertFavoriteFitsItemBudget,
  assertFavoritesPayloadWithinBudget,
  normalizeFavoriteRecord,
} from './services/favorite/storage-guards'
export * from './services/favorite/types'
export * from './services/favorite/errors'

// 导出高级模块相关类型
export * from './types/advanced'

// 导出评估服务相关
export * from './services/evaluation/types'
export * from './services/evaluation/errors'
export { EvaluationService, createEvaluationService } from './services/evaluation/service'
export * from './services/evaluation/rewrite-from-evaluation'

// 导出图像理解服务相关
export * from './services/image-understanding/types'
export { ImageUnderstandingService, createImageUnderstandingService } from './services/image-understanding/service'
export { ElectronImageUnderstandingServiceProxy } from './services/image-understanding/electron-proxy'

// 🆕 导出变量提取服务相关
export * from './services/variable-extraction/types'
export * from './services/variable-extraction/errors'
export { VariableExtractionService, createVariableExtractionService } from './services/variable-extraction/service'

// 🆕 导出变量值生成服务相关
export * from './services/variable-value-generation/types'
export * from './services/variable-value-generation/errors'
export { VariableValueGenerationService, createVariableValueGenerationService } from './services/variable-value-generation/service'
export * from './services/llm/local-discovery'
export * from './services/llm/local-service-models'

// Source-bound discovery only: no manager initialization or private model export.
export * from './services/asset-reader'
export type * from './services/text-comparison/types'
export { createComparisonRepository } from './services/text-comparison/repository'
export type { ComparisonRepository, ComparisonStorage } from './services/text-comparison/repository'
export { createBrowserBridgeHost } from './services/browser-bridge/session'
export type { BrowserBridgeHost, BrowserSourceSession } from './services/browser-bridge/session'
export * from './services/browser-bridge/protocol'
// Provider-centric connection model, lossless migration, probes, and legacy facades
export * from './services/provider-connection'

export { ComparisonRepositoryError } from './services/text-comparison/validation'
