/**
 * 统一的 LLM JSON / Markdown 代码块提取与平衡解析工具。
 *
 * 解决非贪婪正则（`/```json([\s\S]*?)```/`）在以下场景的截断与误匹配问题：
 * 1. 原始 JSON 字符串值中包含 Markdown 代码块（```json ... ```）或尾部附带说明用示例围栏
 * 2. 外层围栏包裹的 JSON 字符串值中包含反引号围栏（```）
 * 3. 代码块之前的说明文本、行尾反斜杠或非 JSON 代码块中包含未闭合双引号（"）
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

function countBackticks(text: string, start: number): number {
  let count = 0;
  while (start + count < text.length && text[start + count] === '`') {
    count++;
  }
  return count;
}

function isAtLineStart(text: string, index: number): boolean {
  for (let i = index - 1; i >= 0; i--) {
    const ch = text[i];
    if (ch === '\n' || ch === '\r') return true;
    if (ch !== ' ' && ch !== '\t') return false;
  }
  return true;
}

function isOnlyHorizontalWhitespaceToEol(text: string, start: number): boolean {
  let i = start;
  while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i++;
  return i >= text.length || text[i] === '\n' || text[i] === '\r';
}

/**
 * 检查从 lineStart 起是否为独立的行首闭合围栏（允许前导与尾随水平空白）。
 */
function isStandaloneClosingFenceLine(text: string, lineStart: number, minTicks: number): boolean {
  let i = lineStart;
  while (i < text.length && (text[i] === ' ' || text[i] === '\t')) i++;
  const ticks = countBackticks(text, i);
  if (ticks < minTicks) return false;
  return isOnlyHorizontalWhitespaceToEol(text, i + ticks);
}

/**
 * 检查非行首的开围栏是否在同一行内存在对应的闭合围栏（内联围栏，如 `Result: ```json {...} ``` `），
 * 避免正文内散落的 ``Use ```json blocks:`` 被误判为跨行开围栏。
 */
function hasSameLineClosingFence(text: string, searchStart: number, minTicks: number): boolean {
  for (let i = searchStart; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\n' || ch === '\r') return false;
    if (ch === '"') {
      const endQuote = scanQuotedStringEnd(text, i, true);
      if (endQuote >= 0) {
        i = endQuote;
        continue;
      }
      continue;
    }
    if (ch === '`') {
      const ticks = countBackticks(text, i);
      if (ticks >= minTicks) return true;
      i += ticks - 1;
    }
  }
  return false;
}

/**
 * 从 startQuoteIndex（必须指向 `"`）开始扫描 JSON 字符串结束引号索引。
 * @param stopAtNewline 为 true 时不跨越真实换行符，防止 prose 中孤立双引号（含行尾 `\`）跨行吞掉后续围栏。
 * @param closingFenceLen 处于围栏内部时传入开围栏长度，遇到独立行首闭合围栏立即终止，防止孤立引号吞掉闭合围栏。
 */
function scanQuotedStringEnd(
  text: string,
  startQuoteIndex: number,
  stopAtNewline: boolean,
  closingFenceLen?: number
): number {
  for (let i = startQuoteIndex + 1; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') {
      const next = text[i + 1];
      if (next === '\n' || next === '\r') {
        if (stopAtNewline) return -1;
        // 不跳过换行符本身，确保下一轮迭代能执行行首闭合围栏检测
        continue;
      }
      i++;
      continue;
    }
    if (ch === '"') return i;
    if (ch === '\n' || ch === '\r') {
      if (stopAtNewline) return -1;
      if (closingFenceLen !== undefined) {
        const nextLineStart = ch === '\r' && text[i + 1] === '\n' ? i + 2 : i + 1;
        if (isStandaloneClosingFenceLine(text, nextLineStart, closingFenceLen)) {
          return -1;
        }
      }
    }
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

function isValidOrRepairableLeadingJson(slice: string, hasTrailingContent: boolean): boolean {
  try {
    const parsed: unknown = JSON.parse(slice);
    if (isPlainObject(parsed)) return true;
    if (Array.isArray(parsed)) {
      // 顶层数组若后面紧跟其他内容（如 `[1]\n```json\n{...}\n``` `），仅当数组本身含结构化对象/围栏时视作响应主体
      if (!hasTrailingContent) return true;
      return slice.includes('{') || slice.includes('```');
    }
    return false;
  } catch {
    // 允许带轻度语法错误（如尾随逗号）的顶层 JSON 对象，但拒绝 `[Analysis]` / `[分析]` / `{Step 1}` 等非 JSON 标签
    if (slice.startsWith('{')) {
      const afterBrace = slice.slice(1).trimStart();
      if (!afterBrace.startsWith('"')) return false;
      const keyEnd = scanQuotedStringEnd(afterBrace, 0, true);
      if (keyEnd < 0) return false;
      return afterBrace.slice(keyEnd + 1).trimStart().startsWith(':');
    }
    if (slice.startsWith('[')) {
      const afterBracket = slice.slice(1).trimStart();
      return afterBracket.startsWith('{') || (!hasTrailingContent && (afterBracket.startsWith('[') || afterBracket.startsWith('"')));
    }
    return false;
  }
}

/**
 * 若文本去掉前导空白后直接以合法（或仅含轻度语法错误的）顶层 JSON 对象/数组开头，返回其 `[start, end]` 闭区间。
 * 拒绝 `[Analysis]`、`[分析]`、`{Step 1}` 等非 JSON 标签前缀，避免误跳过后续 ` ```json ` 围栏。
 */
function findLeadingBalancedJsonRange(text: string): [number, number] | null {
  let start = 0;
  while (start < text.length && /\s/.test(text[start])) start++;
  if (start >= text.length) return null;
  if (text[start] !== '{' && text[start] !== '[') return null;
  const end = findBalancedJsonEnd(text, start);
  if (end < 0) return null;
  const slice = text.slice(start, end + 1);
  const hasTrailingContent = text.slice(end + 1).trim().length > 0;
  return isValidOrRepairableLeadingJson(slice, hasTrailingContent) ? [start, end] : null;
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

function firstNonWhitespaceChar(text: string, start: number): string {
  for (let i = start; i < text.length; i++) {
    if (!/\s/.test(text[i])) return text[i];
  }
  return '';
}

/**
 * 提取文本中的顶层 Markdown 代码围栏，跳过 JSON 字符串内部的反引号。
 * 若整个文本以完整的原始 JSON 对象/数组开头，则不会将其字符串字段内的围栏误识别为顶层围栏。
 */
export function extractCodeFences(content: string): CodeFenceBlock[] {
  const blocks: CodeFenceBlock[] = [];
  const leadingJson = findLeadingBalancedJsonRange(content);
  let i = leadingJson ? leadingJson[1] + 1 : 0;

  let activeFence: {
    len: number;
    language: string;
    bodyStart: number;
    jsonLike: boolean;
    sameLine: boolean;
  } | null = null;

  while (i < content.length) {
    const ch = content[i];

    if (ch === '"') {
      // 围栏外部只跳过同行闭合的引号字符串，避免 prose 中的孤立双引号跨行吞掉开围栏；
      // 围栏内部仅在 JSON（或以 {/[ 开头的无语言标签）代码块内跳过引号字符串，且绝不跨越行首闭合围栏。
      if (activeFence === null || activeFence.jsonLike) {
        const endQuote = scanQuotedStringEnd(
          content,
          i,
          activeFence === null || activeFence.sameLine,
          activeFence && !activeFence.sameLine ? activeFence.len : undefined
        );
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
          const opensAtEol = isOnlyHorizontalWhitespaceToEol(content, langEnd);
          const sameLine = !opensAtEol && hasSameLineClosingFence(content, langEnd, tickCount);
          if (isAtLineStart(content, i) || opensAtEol || sameLine) {
            const language = content.slice(i + tickCount, langEnd).toLowerCase();
            const firstBodyChar = firstNonWhitespaceChar(content, langEnd);
            const jsonLike =
              language === 'json' ||
              (language === '' && (firstBodyChar === '{' || firstBodyChar === '['));
            activeFence = { len: tickCount, language, bodyStart: langEnd, jsonLike, sameLine };
            i = langEnd;
            continue;
          }
        }
      } else if (
        tickCount >= activeFence.len &&
        (activeFence.sameLine || (isAtLineStart(content, i) && isOnlyHorizontalWhitespaceToEol(content, i + tickCount)))
      ) {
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
 * 提取首个非空 JSON 代码块内容；
 * - 若响应本身直接以完整的顶层 JSON 开头，则精确返回该顶层 JSON 切片，避免被尾部说明文字或示例围栏干扰；
 * - 若不存在符合条件的非空围栏，返回原始内容。
 */
export function extractJsonFence(
  content: string,
  options: ExtractJsonFenceOptions = {}
): string {
  const leadingJson = findLeadingBalancedJsonRange(content);
  if (leadingJson) {
    return content.slice(leadingJson[0], leadingJson[1] + 1);
  }

  const { allowUnlabeled = false } = options;
  const nonEmptyBlocks = extractCodeFences(content).filter((block) => block.content.length > 0);
  const jsonBlock = nonEmptyBlocks.find((block) => block.language === 'json');
  if (jsonBlock) return jsonBlock.content;

  if (allowUnlabeled) {
    const unlabeledJsonLike = nonEmptyBlocks.find(
      (block) =>
        block.language === '' &&
        (block.content.startsWith('{') || block.content.startsWith('['))
    );
    if (unlabeledJsonLike) return unlabeledJsonLike.content;

    const unlabeled = nonEmptyBlocks.find((block) => block.language === '');
    if (unlabeled) return unlabeled.content;
  }

  return content;
}

/**
 * 从模型响应中解析顶层 JSON 对象（兼容 raw JSON、```json / ``` 围栏、值内反引号及尾部说明文字）。
 */
export function parseModelJsonObject(rawText: string): Record<string, unknown> {
  const trimmed = rawText.trim();
  const leadingRange = findLeadingBalancedJsonRange(trimmed);
  let jsonText: string;

  if (leadingRange && trimmed[leadingRange[0]] === '{') {
    jsonText = trimmed.slice(leadingRange[0], leadingRange[1] + 1);
  } else {
    const candidate = extractJsonFence(trimmed, { allowUnlabeled: true }).trim() || trimmed;
    const start = candidate.indexOf('{');
    const balancedEnd = start >= 0 ? findBalancedJsonEnd(candidate, start) : -1;
    const end = balancedEnd >= 0 ? balancedEnd : candidate.lastIndexOf('}');
    jsonText = start >= 0 && end >= start ? candidate.slice(start, end + 1) : candidate;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch (cause) {
    const error = new Error('Model response is not valid JSON');
    Object.defineProperty(error, 'cause', { value: cause, configurable: true, writable: true });
    throw error;
  }
  if (!isPlainObject(parsed)) {
    throw new Error('Model response is not a valid JSON object');
  }
  return parsed;
}
