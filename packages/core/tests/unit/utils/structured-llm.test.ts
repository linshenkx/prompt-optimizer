import { describe, expect, it, vi } from 'vitest';
import {
  extractRawLLMText,
  parseStructuredJson,
} from '../../../src/utils/structured-llm';

describe('structured-llm unified JSON parsing', () => {
  it('extracts text from string or LLMResponse objects and guards nullish inputs', () => {
    expect(extractRawLLMText('hello')).toBe('hello');
    expect(extractRawLLMText({ content: 'world' })).toBe('world');
    expect(extractRawLLMText(undefined as unknown as string)).toBe('');
    expect(extractRawLLMText({ content: undefined } as unknown as { content: string })).toBe('');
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

  it('preserves highest-priority domain validation errors over later fallback validation or syntax errors', () => {
    expect(() =>
      parseStructuredJson('ignored', {
        extractCandidates: () => ['{"score": "not-a-number"}', '{"fallback": true}', ''],
        validate: (parsed) => {
          const obj = parsed as { score?: unknown };
          if ('score' in obj) throw new Error('score must be a number');
          throw new Error('generic fallback mismatch');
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

  it('maps both validation and pure syntax failures via onParseError', () => {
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

    expect(() =>
      parseStructuredJson('', {
        onParseError: (err) => new CustomParseError(`syntax: ${(err as Error).message}`),
      })
    ).toThrowError(CustomParseError);
  });
});
