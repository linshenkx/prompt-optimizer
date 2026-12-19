/** 提取首个 JSON 代码块，跳过字符串中的 Markdown 示例（包括转义引号）。 */
export function extractVariableJson(content: string): string {
  let start: number | undefined;
  for (const match of content.matchAll(/"(?:\\.|[^"\\])*"|```json\b|```/gi)) {
    const token = match[0];
    if (token.startsWith('"')) continue;
    if (start !== undefined) return content.slice(start, match.index).trim();
    if (token.toLowerCase() === '```json') start = match.index + token.length;
  }
  return content;
}
