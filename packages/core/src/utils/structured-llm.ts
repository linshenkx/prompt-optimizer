import { jsonrepair } from 'jsonrepair';
import type { ILLMService, LLMResponse, Message } from '../services/llm/types';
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

export interface InvokeStructuredJsonParams<T> extends ParseStructuredJsonOptions<T> {
  messages: Message[];
  modelKey: string;
}

export function extractRawLLMText(output: RawLLMTextOutput): string {
  return typeof output === 'string' ? output : output.content;
}

/**
 * 统一的结构化 JSON 响应解析器：
 * 1. 通过 json-response.ts 提取候选 JSON（或使用调用方提供的候选列表）
 * 2. 语法解析阶段：优先原生 JSON.parse，失败后再尝试 jsonrepair 修复（二者均失败才触发 onRepairWarn）
 * 3. 结构校验阶段：对解析出的合法 JSON 单独执行 validate（绝不因校验失败重复解析或误报修复警告）
 */
export function parseStructuredJson<T = unknown>(
  output: RawLLMTextOutput,
  options: ParseStructuredJsonOptions<T> = {}
): T {
  const rawText = extractRawLLMText(output);
  const candidates = options.extractCandidates
    ? options.extractCandidates(rawText)
    : [extractJsonFence(rawText, { allowUnlabeled: options.allowUnlabeledFence })];

  let lastError: unknown = new Error('No JSON candidate found in LLM output');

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
        lastError = repairError;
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
      lastError = validationError;
    }
  }

  if (options.onParseError) {
    throw options.onParseError(lastError, rawText);
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

/**
 * 统一的结构化 JSON LLM 调用收口点：
 * 封装 LLM 请求与结构化 JSON 解析校验，作为后续原生 Structured Outputs (json_schema) 的统一扩展边界。
 */
export async function invokeStructuredJson<T = unknown>(
  llmService: ILLMService,
  params: InvokeStructuredJsonParams<T>
): Promise<T> {
  const rawOutput: RawLLMTextOutput =
    typeof llmService.sendMessage === 'function'
      ? await llmService.sendMessage(params.messages, params.modelKey)
      : await llmService.sendMessageStructured(params.messages, params.modelKey);

  return parseStructuredJson<T>(rawOutput, params);
}
