import { describe, expect, it } from 'vitest';
import {
  extractBalancedJson,
  extractCodeFences,
  extractJsonFence,
  findBalancedJsonEnd,
  parseModelJsonObject,
} from '../../../src/utils/json-response';
import { extractReplicatedVideoPrompt } from '../../../src/services/mcp-business/runs';

describe('json-response unified extractor', () => {
  const embeddedMarkdown = ['```json', '{"message": "Hello"}', '```'].join('\n');

  it('does not select inner code blocks inside raw JSON responses', () => {
    const raw = JSON.stringify({
      variables: [{ name: 'example', value: embeddedMarkdown }],
      summary: 'Done',
    });

    expect(extractCodeFences(raw)).toEqual([]);
    expect(extractJsonFence(raw)).toBe(raw);
    expect(parseModelJsonObject(raw)).toEqual({
      variables: [{ name: 'example', value: embeddedMarkdown }],
      summary: 'Done',
    });
  });

  it('keeps embedded code fences inside fenced JSON strings', () => {
    const payload = {
      values: [{ name: 'example', value: embeddedMarkdown, reason: 'JSON example' }],
      summary: 'Done',
    };
    const fenced = ['```json', JSON.stringify(payload), '```'].join('\n');

    expect(extractJsonFence(fenced)).toBe(JSON.stringify(payload));
    expect(parseModelJsonObject(fenced)).toEqual(payload);
  });

  it('handles unmatched quotes in leading prose before a JSON fence', () => {
    const response = [
      'The prompt contains a literal " quote before the output:',
      '```json',
      '{"variables": [], "summary": "OK"}',
      '```',
    ].join('\n');

    expect(extractJsonFence(response)).toBe('{"variables": [], "summary": "OK"}');
    expect(parseModelJsonObject(response)).toEqual({ variables: [], summary: 'OK' });
  });

  it('handles non-JSON fences containing unmatched quotes before a JSON fence', () => {
    const response = [
      '```markdown',
      'Note with unmatched " quote',
      '```',
      '```json',
      '{"score": 92, "note": "```ts\\nconst x = 1\\n```"}',
      '```',
    ].join('\n');

    const fences = extractCodeFences(response);
    expect(fences).toHaveLength(2);
    expect(fences[0].language).toBe('markdown');
    expect(fences[1].language).toBe('json');
    expect(JSON.parse(extractJsonFence(response))).toEqual({
      score: 92,
      note: '```ts\nconst x = 1\n```',
    });
  });

  it('supports 4-backtick outer fences containing 3-backtick blocks', () => {
    const payload = { prompt: 'Example:\n```json\n{"a":1}\n```' };
    const response = ['````json', JSON.stringify(payload), '````'].join('\n');

    expect(parseModelJsonObject(response)).toEqual(payload);
  });

  it('supports unlabeled fences only when allowUnlabeled is enabled', () => {
    const payload = { prompt: 'Use ```bash\necho hi\n``` here' };
    const response = ['Here you go:', '```', JSON.stringify(payload), '```'].join('\n');

    expect(extractJsonFence(response)).toBe(response);
    expect(extractJsonFence(response, { allowUnlabeled: true })).toBe(JSON.stringify(payload));
    expect(parseModelJsonObject(response)).toEqual(payload);
  });

  it('extracts balanced JSON objects and arrays while ignoring braces in strings and trailing prose', () => {
    const raw = 'Output: {"prompt": "use \\"}\\" and {x}"} trailing {ignored}';
    expect(findBalancedJsonEnd(raw, raw.indexOf('{'))).toBe(raw.indexOf('} trailing'));
    expect(extractBalancedJson(raw)).toBe('{"prompt": "use \\"}\\" and {x}"}');
    expect(parseModelJsonObject(raw)).toEqual({ prompt: 'use "}" and {x}' });
  });

  it('does not let unmatched quotes in unlabeled non-JSON fences or single-quoted JSON swallow closing fences', () => {
    const unlabeledBeforeJson = [
      '```',
      'Note with unmatched " quote',
      '```',
      '```json',
      '{"score": 90, "reason": "Good"}',
      '```',
    ].join('\n');
    expect(JSON.parse(extractJsonFence(unlabeledBeforeJson))).toEqual({
      score: 90,
      reason: 'Good',
    });

    const singleQuotedJson = [
      '```json',
      "{'score': 85, 'note': 'Has one \" quote'}",
      '```',
      'Summary: "done"',
    ].join('\n');
    expect(extractJsonFence(singleQuotedJson)).toBe("{'score': 85, 'note': 'Has one \" quote'}");
  });

  it('does not let a trailing backslash in prose bypass newline boundary and swallow a JSON fence', () => {
    const response = [
      'Path is "C:\\',
      '```json',
      '{"a": 1}',
      '```',
    ].join('\n');

    expect(extractJsonFence(response)).toBe('{"a": 1}');
    expect(parseModelJsonObject(response)).toEqual({ a: 1 });
  });

  it('keeps leading raw JSON instead of being hijacked by a trailing example fence', () => {
    const root = {
      variables: [{ name: 'x', value: embeddedMarkdown }],
      summary: 'Done',
    };
    const response = [
      JSON.stringify(root),
      '',
      'Example:',
      '```json',
      '{"demo": 1}',
      '```',
    ].join('\n');

    expect(extractJsonFence(response)).toBe(response);
    expect(parseModelJsonObject(response)).toEqual(root);
  });

  it('prefers non-empty json fences over earlier unlabeled or empty fences', () => {
    const response = [
      '```',
      'Scene 1 -> Scene 2',
      '```',
      '```json',
      '```',
      '```json',
      '{"prompt": "cat"}',
      '```',
    ].join('\n');

    expect(extractJsonFence(response, { allowUnlabeled: true })).toBe('{"prompt": "cat"}');
    expect(parseModelJsonObject(response)).toEqual({ prompt: 'cat' });
  });

  it('ignores stray inline fence mentions in prose before a real JSON fence', () => {
    const response = [
      'Use ```json blocks for structured output:',
      '```json',
      '{"ok": true}',
      '```',
    ].join('\n');

    expect(extractJsonFence(response)).toBe('{"ok": true}');
    expect(parseModelJsonObject(response)).toEqual({ ok: true });
  });

  it('keeps Error.cause non-enumerable on invalid JSON', () => {
    let caught: unknown;
    try {
      parseModelJsonObject('not json at all');
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(Error);
    expect((caught as Error & { cause?: unknown }).cause).toBeInstanceOf(SyntaxError);
    expect(Object.keys(caught as object)).not.toContain('cause');
  });

  it('does not truncate plain-text video prompts containing inline JSON snippets', () => {
    const plain = 'A cyberpunk monitor displaying {"prompt": "hello world"} in glowing green text.';
    expect(extractReplicatedVideoPrompt(plain)).toBe(plain);

    const fencedWithProse = [
      'Here is the replicated prompt:',
      '```json',
      '{"prompt": "A slow dolly shot with ```code``` on screen"}',
      '```',
    ].join('\n');
    expect(extractReplicatedVideoPrompt(fencedWithProse)).toBe(
      'A slow dolly shot with ```code``` on screen'
    );
  });
});
