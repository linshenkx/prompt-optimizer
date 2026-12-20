import { jsonrepair } from 'jsonrepair';
import type { LLMResponse } from '../services/llm/types';
import { extractJsonFence } from './json-response';

export type RawLLMTextOutput = string | Pick<LLMResponse, 'content'>;

export interface ParseStructuredJsonOptions<T> {
  /** 是否允许无语言标签的 ``` 围栏（默认 false，仅匹配 ```json） */
  allowUnlabeledFence?: boolean;
  /** 可选自定义多候选提取器（例如 EvaluationService 的优先级候选列表） */
  extractCandidates?: (rawText: string) => string[];
  /** 可选领域结构校验与标准化函数 */
  validate?: (parsed: unknown) => T;
  /** 可选领域错误包装器 */
  onParseError?: (error: unknown, rawText: string) => Error;
  /** 仅在 JSON 语法解析与 jsonrepair 修复均失败时触发警告（不因合法 JSON 的业务结构不匹配误报） */
  onRepairWarn?: (error: unknown) => void;
}

export function extractRawLLMText(output: RawLLMTextOutput): string {
  if (typeof output === 'string') return output;
  if (output && typeof output === 'object' && typeof output.content === 'string') {
    return output.content;
  }
  return '';
}

/**
 * 统一的结构化 JSON 响应解析器：
 * 1. 通过 json-response.ts 提取候选 JSON（或使用调用方提供的候选列表）
 * 2. 语法解析阶段：优先原生 JSON.parse，失败后再尝试 jsonrepair 修复（二者均失败才触发 onRepairWarn）
 * 3. 结构校验阶段：对解析出的合法 JSON 单独执行 validate（绝不因校验失败重复解析或误报修复警告）
 * 4. 全部候选失败时优先保留首个（最高优先级候选的）领域校验错误，不被后续兜底候选的校验或语法报错覆盖
 */
export function parseStructuredJson<T = unknown>(
  output: RawLLMTextOutput,
  options: ParseStructuredJsonOptions<T> = {}
): T {
  const rawText = extractRawLLMText(output);
  const candidates = options.extractCandidates
    ? options.extractCandidates(rawText)
    : [extractJsonFence(rawText, { allowUnlabeled: options.allowUnlabeledFence })];

  let hasValidationError = false;
  let firstValidationError: unknown;
  let lastSyntaxError: unknown;

  for (const candidate of candidates) {
    // 阶段 1：JSON 语法解析（先原生解析，失败再 jsonrepair 修复）
    let parsed: unknown;
    let syntaxOk = false;
    try {
      parsed = JSON.parse(candidate);
      syntaxOk = true;
    } catch {
      try {
        parsed = JSON.parse(jsonrepair(candidate));
        syntaxOk = true;
      } catch (repairError) {
        lastSyntaxError = repairError;
        options.onRepairWarn?.(repairError);
      }
    }

    if (!syntaxOk) continue;

    // 阶段 2：领域结构校验与标准化（只执行一次，不触发 onRepairWarn）
    if (!options.validate) {
      return parsed as T;
    }
    try {
      return options.validate(parsed);
    } catch (validationError) {
      if (!hasValidationError) {
        hasValidationError = true;
        firstValidationError = validationError;
      }
    }
  }

  const finalError = hasValidationError
    ? firstValidationError
    : (lastSyntaxError ?? new Error('No JSON candidate found in LLM output'));

  if (options.onParseError) {
    throw options.onParseError(finalError, rawText);
  }
  throw finalError instanceof Error ? finalError : new Error(String(finalError));
}
