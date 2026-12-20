/**
 * 统一的 LLM JSON / Markdown 代码块提取与平衡解析工具。
 *
 * 解决非贪婪正则（`/```json([\s\S]*?)```/`）在以下场景的截断与误匹配问题：
 * 1. 原始 JSON 字符串值中包含 Markdown 代码块（```json ... ```）
 * 2. 外层围栏包裹的 JSON 字符串值中包含反引号围栏（```）
 * 3. 代码块之前的说明文本包含未闭合双引号（"）
 * 4. 多反引号围栏（````json ... ````）或 JSON 后附带含花括号的说明文字
 */

export interface CodeFenceBlock {
  language: string;
  content: string;
}

export interface ExtractJsonFenceOptions {
  /** 是否允许无语言标签的 ``` 代码块（默认 false，仅匹配 ```json） */
  allowUnlabeled?: boolean;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 从 startQuoteIndex（必须指向 `"`）开始扫描 JSON 字符串结束引号索引。
 * @param stopAtNewline 为 true 时不跨越真实换行符，防止 prose 中孤立双引号跨行吞掉后续围栏。
 */
function scanQuotedStringEnd(text: string, startQuoteIndex: number, stopAtNewline: boolean): number {
  for (let i = startQuoteIndex + 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') {
      i++;
      continue;
    }
    if (ch === '"') return i;
    if (stopAtNewline && (ch === '\n' || ch === '\r')) return -1;
  }
  return -1;
}

/**
 * 从 start（指向 `{` 或 `[`）开始查找平衡的 JSON 结束位置（字符串感知）。
 * 未找到闭合边界时返回 -1。
 */
export function findBalancedJsonEnd(text: string, start: number): number {
  const open = text[start];
  if (open !== '{' && open !== '[') return -1;
  const close = open === '{' ? '}' : ']';

  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === '\\') {
        i++;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === open) {
      depth++;
    } else if (ch === close) {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * 从文本中提取首个平衡的 JSON 对象或数组子串（默认提取 `{...}`）。
 */
export function extractBalancedJson(text: string, openChar: '{' | '[' = '{'): string | null {
  const start = text.indexOf(openChar);
  if (start < 0) return null;
  const end = findBalancedJsonEnd(text, start);
  return end >= 0 ? text.slice(start, end + 1) : null;
}

function countBackticks(text: string, start: number): number {
  let count = 0;
  while (start + count < text.length && text[start + count] === '`') {
    count++;
  }
  return count;
}

function isLanguageChar(ch: string): boolean {
  const code = ch.charCodeAt(0);
  return (
    (code >= 48 && code <= 57) || // 0-9
    (code >= 65 && code <= 90) || // A-Z
    (code >= 97 && code <= 122) || // a-z
    code === 45 || // -
    code === 95 // _
  );
}

/**
 * 提取文本中的顶层 Markdown 代码围栏，跳过 JSON 字符串内部的反引号。
 * 若整个文本以完整的原始 JSON 对象/数组开头，则不会将其字符串字段内的围栏误识别为顶层围栏。
 */
export function extractCodeFences(content: string): CodeFenceBlock[] {
  const blocks: CodeFenceBlock[] = [];
  let i = 0;

  // 若文本本身以顶层原始 JSON 开头，先跳过该完整 JSON 根结构，避免误提取其字符串内的 Markdown 示例。
  while (i < content.length && /\s/.test(content[i])) i++;
  if (i < content.length && (content[i] === '{' || content[i] === '[')) {
    const jsonEnd = findBalancedJsonEnd(content, i);
    if (jsonEnd >= 0) {
      i = jsonEnd + 1;
    } else {
      i = 0;
    }
  } else {
    i = 0;
  }

  let activeFence: { len: number; language: string; bodyStart: number } | null = null;

  while (i < content.length) {
    const ch = content[i];

    if (ch === '"') {
      // 围栏外部只跳过同行闭合的引号字符串，避免 prose 中的孤立双引号跨行吞掉开围栏；
      // 仅在 JSON 或无语言标签围栏内部跳过可能跨行的 JSON 字符串，避免非 JSON 代码块（如 markdown）中的孤立引号吞掉闭合围栏。
      if (activeFence === null || activeFence.language === 'json' || activeFence.language === '') {
        const endQuote = scanQuotedStringEnd(content, i, activeFence === null);
        if (endQuote >= 0) {
          i = endQuote + 1;
          continue;
        }
      }
      i++;
      continue;
    }

    if (ch === '`') {
      const tickCount = countBackticks(content, i);
      if (activeFence === null) {
        if (tickCount >= 3) {
          let langEnd = i + tickCount;
          while (langEnd < content.length && isLanguageChar(content[langEnd])) {
            langEnd++;
          }
          const language = content.slice(i + tickCount, langEnd).toLowerCase();
          activeFence = { len: tickCount, language, bodyStart: langEnd };
          i = langEnd;
          continue;
        }
      } else if (tickCount >= activeFence.len) {
        blocks.push({
          language: activeFence.language,
          content: content.slice(activeFence.bodyStart, i).trim(),
        });
        activeFence = null;
        i += tickCount;
        continue;
      }
      i += tickCount;
      continue;
    }

    i++;
  }

  return blocks;
}

/**
 * 提取首个 JSON 代码块内容；若不存在符合条件的围栏则返回原始内容。
 */
export function extractJsonFence(
  content: string,
  options: ExtractJsonFenceOptions = {}
): string {
  const { allowUnlabeled = false } = options;
  const blocks = extractCodeFences(content);
  const matched = blocks.find(
    (block) => block.language === 'json' || (allowUnlabeled && block.language === '')
  );
  return matched ? matched.content : content;
}

/**
 * 从模型响应中解析顶层 JSON 对象（兼容 raw JSON、```json / ``` 围栏、值内反引号及尾部说明文字）。
 */
export function parseModelJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const candidate = extractJsonFence(trimmed, { allowUnlabeled: true }).trim() || trimmed;
  const start = candidate.indexOf('{');
  const balancedEnd = start >= 0 ? findBalancedJsonEnd(candidate, start) : -1;
  const end = balancedEnd >= 0 ? balancedEnd : candidate.lastIndexOf('}');
  const jsonText = start >= 0 && end >= start ? candidate.slice(start, end + 1) : candidate;

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (cause) {
    const error = new Error('Model response is not valid JSON') as Error & { cause?: unknown };
    error.cause = cause;
    throw error;
  }
  if (!isPlainObject(parsed)) {
    throw new Error('Model response is not a valid JSON object');
  }
  return parsed;
}
