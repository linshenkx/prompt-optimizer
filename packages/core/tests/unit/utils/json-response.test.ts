import { describe, expect, it } from 'vitest';
import {
  extractBalancedJson,
  extractCodeFences,
  extractJsonFence,
  findBalancedJsonEnd,
  parseModelJsonObject,
} from '../../../src/utils/json-response';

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
});
