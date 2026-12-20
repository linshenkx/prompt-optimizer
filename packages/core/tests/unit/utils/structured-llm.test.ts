import { describe, expect, it, vi } from 'vitest';
import {
  extractRawLLMText,
  parseStructuredJson,
} from '../../../src/utils/structured-llm';

describe('structured-llm unified JSON parsing', () => {
  it('extracts text from string or LLMResponse objects', () => {
    expect(extractRawLLMText('hello')).toBe('hello');
    expect(extractRawLLMText({ content: 'world' })).toBe('world');
  });

  it('repairs and validates fenced JSON with embedded Markdown code blocks', () => {
    const snippet = ['```json', '{"inner": 1}', '```'].join('\n');
    const raw = [
      'Result:',
      '```json',
      `{"code": ${JSON.stringify(snippet)}, "count": 2,}`,
      '```',
    ].join('\n');

    const result = parseStructuredJson<{ code: string; count: number }>(raw, {
      validate: (parsed) => {
        const obj = parsed as { code: string; count: number };
        if (typeof obj.code !== 'string' || typeof obj.count !== 'number') {
          throw new Error('invalid shape');
        }
        return obj;
      },
    });

    expect(result).toEqual({ code: snippet, count: 2 });
  });

  it('tries multiple candidates in priority order until validation succeeds without duplicate validate calls or false repair warnings', () => {
    const onRepairWarn = vi.fn();
    const validate = vi.fn((parsed: unknown) => {
      const obj = parsed as { score?: number };
      if (typeof obj.score !== 'number') throw new Error('missing score');
      return { score: obj.score };
    });

    const result = parseStructuredJson<{ score: number }>('ignored', {
      extractCandidates: () => ['', '{"unrelated": true}', '{"score": 95}'],
      validate,
      onRepairWarn,
    });

    expect(result).toEqual({ score: 95 });
    // Only the unrepairable empty candidate triggers onRepairWarn; each valid JSON candidate is validated once.
    expect(validate).toHaveBeenCalledTimes(2);
    expect(onRepairWarn).toHaveBeenCalledTimes(1);
  });

  it('preserves domain validation errors over trailing fallback candidate syntax errors', () => {
    expect(() =>
      parseStructuredJson('ignored', {
        extractCandidates: () => ['{"score": "not-a-number"}', ''],
        validate: () => {
          throw new Error('score must be a number');
        },
      })
    ).toThrow('score must be a number');
  });

  it('produces an explicit error when extractCandidates returns an empty list', () => {
    expect(() =>
      parseStructuredJson('   ', {
        extractCandidates: () => [],
      })
    ).toThrow('No JSON candidate found in LLM output');
  });

  it('maps parse or validation failures via onParseError', () => {
    class CustomParseError extends Error {}

    expect(() =>
      parseStructuredJson('broken', {
        validate: () => {
          throw new Error('bad payload');
        },
        onParseError: (err, rawText) =>
          new CustomParseError(`${(err as Error).message} (${rawText.length})`),
      })
    ).toThrowError(CustomParseError);
  });
});
