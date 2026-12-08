import { advancedParameterDefinitions, AdvancedParameterDefinition } from './advancedParameterDefinitions'
import type { UnifiedParameterDefinition } from './parameter-schema'
import type { TextModelConfig } from './types'
import type { ITextAdapterRegistry } from '../llm/types'
import { ModelConfigError } from '../llm/errors'
import {
  getTextModelConfigIdentity,
  hasTextModelMetadataIdentityMismatch,
  resolveTextModelParameterDefinitions
} from './metadata-resolver'
import {
  validateOverrides,
  type ParameterValidationError,
  type ParameterValidationWarning
} from './parameter-utils'

export interface LLMValidationResult {
  isValid: boolean
  errors: ValidationError[]
  warnings: ValidationWarning[]
}

export interface ValidationError {
  parameterName: string
  parameterValue: any
  message: string
  expectedType?: string
  expectedRange?: string
}

export interface ValidationWarning {
  parameterName: string
  parameterValue: any
  message: string
}


/**
 * 验证llmParams中的已知参数（增强安全版本）
 */
export function validateLLMParams(
  llmParams: Record<string, any> | undefined,
  provider: string
): LLMValidationResult {
  const result: LLMValidationResult = {
    isValid: true,
    errors: [],
    warnings: []
  }

  if (!llmParams) {
    return result
  }

  const schema = getSupportedParameters(provider).map(mapAdvancedDefinitionToUnified)
  const validationResult = validateOverrides({
    schema,
    overrides: llmParams,
    allowUnknown: true
  })

  if (validationResult.errors.length > 0) {
    result.isValid = false
  }

  result.errors = validationResult.errors.map(mapValidationError)
  result.warnings = validationResult.warnings.map(mapValidationWarning)

  return result
}

/**
 * 获取提供商支持的参数列表
 */
export function getSupportedParameters(provider: string): AdvancedParameterDefinition[] {
  return advancedParameterDefinitions.filter(
    def => def.appliesToProviders.includes(provider)
  )
}

function mapAdvancedDefinitionToUnified(def: AdvancedParameterDefinition): UnifiedParameterDefinition {
  const base: UnifiedParameterDefinition = {
    name: def.name,
    labelKey: def.labelKey,
    descriptionKey: def.descriptionKey,
    type: def.type,
    defaultValue: def.defaultValue,
    minValue: def.minValue,
    maxValue: def.maxValue,
    step: def.step,
    unit: (def as any).unit,
    unitKey: def.unitKey
  }

  if (def.name === 'stopSequences') {
    base.tags = [...(base.tags ?? []), 'string-array']
  }

  return base
}

function mapValidationError(error: ParameterValidationError): ValidationError {
  return {
    parameterName: error.parameterName,
    parameterValue: error.parameterValue,
    message: error.message,
    expectedType: error.expectedType,
    expectedRange: error.expectedRange
  }
}

function mapValidationWarning(warning: ParameterValidationWarning): ValidationWarning {
  return {
    parameterName: warning.parameterName,
    parameterValue: warning.parameterValue,
    message: warning.message
  }
}

/**
 * Pure read-only validation of a TextModelConfig (used by both ModelManager persistence
 * and LLMService in-memory draft connection tests so test-time and save-time rules match).
 */
export function validateTextModelConfig(
  config: TextModelConfig,
  options?: {
    previousConfig?: TextModelConfig
    registry?: ITextAdapterRegistry
  }
): void {
  const previousConfig = options?.previousConfig
  const registry = options?.registry
  const errors: string[] = []

  if (!config.id) {
    errors.push('Missing configuration id')
  }
  if (!config.name) {
    errors.push('Missing model name (name)')
  }
  if (!config.providerMeta || !config.providerMeta.id) {
    errors.push('Missing or invalid provider metadata (providerMeta)')
  }
  if (!config.modelMeta || !config.modelMeta.id) {
    errors.push('Missing or invalid model metadata (modelMeta)')
  }
  if (hasTextModelMetadataIdentityMismatch(config.providerMeta, config.modelMeta)) {
    errors.push(
      `Provider/model metadata mismatch: providerMeta.id '${config.providerMeta?.id}' does not match modelMeta.providerId '${config.modelMeta?.providerId}'`
    )
  }
  if (config.providerId && config.providerMeta?.id && config.providerId !== config.providerMeta.id) {
    errors.push(
      `Provider identity mismatch: providerId '${config.providerId}' does not match providerMeta.id '${config.providerMeta.id}'`
    )
  }
  if (config.modelId && config.modelMeta?.id && config.modelId !== config.modelMeta.id) {
    errors.push(
      `Model identity mismatch: modelId '${config.modelId}' does not match modelMeta.id '${config.modelMeta.id}'`
    )
  }
  if (!config.connectionConfig) {
    errors.push('Missing connection configuration (connectionConfig)')
  }

  if (
    config.paramOverrides !== undefined &&
    (typeof config.paramOverrides !== 'object' ||
      config.paramOverrides === null ||
      Array.isArray(config.paramOverrides))
  ) {
    errors.push('paramOverrides must be an object')
  }
  if (
    config.customParamOverrides !== undefined &&
    (typeof config.customParamOverrides !== 'object' ||
      config.customParamOverrides === null ||
      Array.isArray(config.customParamOverrides))
  ) {
    errors.push('customParamOverrides must be an object')
  }

  const identity = getTextModelConfigIdentity(config)
  const previousIdentity = previousConfig && getTextModelConfigIdentity(previousConfig)
  const sameModel =
    !!identity &&
    !!previousIdentity &&
    identity.providerId === previousIdentity.providerId &&
    identity.modelId === previousIdentity.modelId
  const schema =
    registry && identity
      ? resolveTextModelParameterDefinitions({
          ...identity,
          connectionConfig: config.connectionConfig,
          savedDefinitions: config.modelMeta?.parameterDefinitions ?? [],
          registry
        })
      : config.modelMeta?.parameterDefinitions ?? []
  const validation = validateOverrides({
    schema,
    overrides: config.paramOverrides,
    customOverrides: config.customParamOverrides,
    allowUnknown: true
  })

  if (validation.errors.length > 0) {
    validation.errors.forEach((error) => {
      if (
        sameModel &&
        schema.some((definition) => definition.name === error.parameterName) &&
        Object.prototype.hasOwnProperty.call(previousConfig?.paramOverrides ?? {}, error.parameterName) &&
        JSON.stringify(previousConfig?.paramOverrides?.[error.parameterName]) ===
          JSON.stringify(error.parameterValue)
      ) {
        return
      }
      errors.push(`Parameter ${error.parameterName}: ${error.message}`)
    })
  }

  if (validation.warnings.length > 0) {
    validation.warnings.forEach((warning) => {
      console.warn(`[ModelManager] ${warning.message}`)
    })
  }

  if (errors.length > 0) {
    throw new ModelConfigError('Invalid TextModelConfig: ' + errors.join(', '))
  }
}
