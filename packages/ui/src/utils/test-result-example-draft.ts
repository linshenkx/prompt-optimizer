import {
  promptExampleFromTestRun,
  videoRunKey,
  type PromptSession,
  type PromptTestRun,
  type VideoRun,
} from '@prompt-optimizer/core'

import { isValidVariableName } from '../types/variable'
import { scanVariableNames } from './prompt-variables'
import {
  favoriteReproducibilityExampleFromPromptExample,
  type FavoriteReproducibilityDraft,
  type FavoriteReproducibilityExample,
  type FavoriteReproducibilityVariable,
} from './favorite-reproducibility'

export type TestResultExampleEntry = {
  variantId: string
  promptText?: string
  example: FavoriteReproducibilityExample
}

export const groupTestResultExamples = (entries: readonly TestResultExampleEntry[], fallbackPrompt: string) => {
  const groups = new Map<string, TestResultExampleEntry[]>()
  for (const entry of entries) {
    const content = entry.promptText ?? fallbackPrompt
    const group = groups.get(content)
    if (group) group.push(entry)
    else groups.set(content, [entry])
  }
  return Array.from(groups, ([content, entries]) => ({ content, entries }))
}

export const findTestRunForVariant = (
  session: PromptSession,
  variantId: string,
): PromptTestRun | null => {
  for (const runSet of session.testRuns) {
    const found = runSet.runs.find((run) =>
      run.metadata?.legacyVariantId === variantId ||
      run.id.endsWith(`:test:${variantId}`),
    )
    if (found) return found
  }
  return null
}

export const resolveExampleBasedOnVersionId = (
  session: PromptSession,
  run: PromptTestRun,
): string => {
  if (run.revision.kind === 'record') {
    return run.revision.recordId
  }

  if (run.revision.kind === 'root') {
    return session.optimization.root.id
  }

  if (run.revision.kind === 'asset-version') {
    return run.revision.versionId
  }

  return `${session.id}:draft`
}

/**
 * 将指定测试列的结果转换为收藏示例；没有成功结果的列会被跳过，返回顺序与 variantIds 一致。
 */
export const buildTestResultExampleEntries = (
  session: PromptSession,
  variantIds: readonly string[],
): TestResultExampleEntry[] => {
  const entries: TestResultExampleEntry[] = []

  for (const variantId of new Set(variantIds)) {
    const run = findTestRunForVariant(session, variantId)
    if (!run) continue

    const example = promptExampleFromTestRun(run, {
      basedOnVersionId: resolveExampleBasedOnVersionId(session, run),
    })
    const favoriteExample = example
      ? favoriteReproducibilityExampleFromPromptExample(example)
      : null
    if (favoriteExample) {
      const promptText = run.metadata?.promptText
      entries.push({
        variantId,
        ...(typeof promptText === 'string' && promptText.trim() ? { promptText } : {}),
        example: favoriteExample,
      })
    }
  }

  return entries
}

/**
 * 合并多个示例的参数名为变量草稿（按首次出现顺序去重）。
 */
export const buildTestResultVariableDraft = (
  examples: readonly FavoriteReproducibilityExample[],
  prompt = '',
): FavoriteReproducibilityVariable[] => {
  const names = new Set(scanVariableNames(prompt))
  for (const example of examples) {
    // Video examples store model generation parameters (duration/ratio/audio) in
    // `parameters` for display; only scan actual `{{var}}` placeholders from prompt text.
    if (example.metadata && 'videoParams' in example.metadata) {
      for (const name of scanVariableNames(example.text || '')) {
        if (isValidVariableName(name)) names.add(name)
      }
      continue
    }
    for (const name of Object.keys(example.parameters || {})) {
      if (isValidVariableName(name)) names.add(name)
    }
  }

  return [...names].map((name) => ({
    name,
    required: false,
    options: [],
    source: 'test-run',
  }))
}

export const buildTestResultExampleDraft = (
  entries: readonly TestResultExampleEntry[],
  prompt?: string,
): FavoriteReproducibilityDraft => {
  const examples = entries.map((entry) => entry.example)
  return {
    variables: buildTestResultVariableDraft(examples, prompt),
    examples,
  }
}

export interface VideoResultExampleInput {
  run: VideoRun
  coverAssetId?: string
  modelName?: string
  specs?: string
  costLabel?: string
}

const dedupeIds = (items: string[]): string[] => Array.from(new Set(items.filter(Boolean)))

export const buildVideoResultExampleEntry = (
  input: VideoResultExampleInput,
): TestResultExampleEntry => {
  const { run, coverAssetId, modelName, specs, costLabel } = input
  const parameters: Record<string, string> = {
    capabilityMode: run.capabilityMode,
  }
  for (const [key, value] of Object.entries(run.params || {})) {
    if (value !== undefined && value !== null) {
      parameters[key] = String(value)
    }
  }

  const resolvedModelName = modelName?.trim() || run.modelName?.trim() || run.model
  const outputSummary = [resolvedModelName, specs?.trim(), costLabel?.trim()]
    .filter((item): item is string => Boolean(item))
    .join(' · ')
  const inputImageAssetIds = dedupeIds(run.images.map((image) => image.id))
  const videoInputImages = run.images.map((image) => ({
    assetId: image.id,
    name: image.name,
    role: image.role,
  }))
  const variantId = run.variantId ?? 'b'

  return {
    variantId,
    promptText: run.prompt,
    example: {
      id: `test-run:${videoRunKey(run)}`,
      text: run.prompt,
      parameters,
      ...(outputSummary ? { outputText: outputSummary } : {}),
      // Never persist expiring remote video URLs as static image URLs.
      images: [],
      imageAssetIds: coverAssetId ? [coverAssetId] : [],
      inputImages: [],
      inputImageAssetIds,
      metadata: {
        providerId: run.providerId,
        modelId: run.modelId,
        ...(run.configId ? { modelKey: run.configId } : {}),
        modelName: resolvedModelName,
        wireModel: run.model,
        ...(run.configModelId ? { configModelId: run.configModelId } : {}),
        ...(run.baseURL ? { baseURL: run.baseURL } : {}),
        capabilityMode: run.capabilityMode,
        videoParams: { ...(run.params || {}) },
        ...(run.cost ? { cost: { ...run.cost } } : {}),
        ...(run.usage ? { usage: { ...run.usage } } : {}),
        ...(run.id ? { taskId: run.id } : {}),
        submittedAt: run.submittedAt,
        ...(run.expiresAt ? { expiresAt: run.expiresAt } : {}),
        ...(coverAssetId ? { coverAssetId } : {}),
        ...(videoInputImages.length > 0 ? { videoInputImages } : {}),
      },
    },
  }
}
