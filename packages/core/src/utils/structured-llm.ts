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
  /** 可选修复阶段警告钩子 */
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
 * 2. 优先使用 jsonrepair 修复后解析，失败则回退到原生 JSON.parse
 * 3. 执行领域校验并标准化；全部失败时交由 onParseError 保留领域错误类型
 */
export function parseStructuredJson<T = unknown>(
  output: RawLLMTextOutput,
  options: ParseStructuredJsonOptions<T> = {}
): T {
  const rawText = extractRawLLMText(output);
  const candidates = options.extractCandidates
    ? options.extractCandidates(rawText)
    : [extractJsonFence(rawText, { allowUnlabeled: options.allowUnlabeledFence })];

  let lastError: unknown;
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(jsonrepair(candidate));
      return options.validate ? options.validate(parsed) : (parsed as T);
    } catch (repairError) {
      lastError = repairError;
      options.onRepairWarn?.(repairError);
      try {
        const parsed = JSON.parse(candidate);
        return options.validate ? options.validate(parsed) : (parsed as T);
      } catch {
        // 保留首次修复/校验阶段更有信息量的错误，继续尝试下一个候选
      }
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
