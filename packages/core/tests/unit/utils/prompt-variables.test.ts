import { describe, expect, it } from 'vitest';
import {
  buildPromptExecutionContext,
  hashString,
  hashVariables,
} from '../../../src/utils/prompt-variables';

describe('prompt variable fingerprints', () => {
  it('changes when multiline text moves between two variables', () => {
    const template = 'Draft: {{text}}\nOptions: {{options}}';
    const first = buildPromptExecutionContext(template, {
      options: 'short\ntext=summary',
      text: 'final',
    });
    const second = buildPromptExecutionContext(template, {
      options: 'short',
      text: 'summary\ntext=final',
    });

    expect(first.renderedContent).not.toBe(second.renderedContent);
    expect(first.variablesHash).not.toBe(second.variablesHash);
  });

  it('distinguishes an equals sign in a name from one in a value', () => {
    expect(hashVariables({ 'name=part': 'value' })).not.toBe(
      hashVariables({ name: 'part=value' }),
    );
  });

  it('keeps existing fingerprints for single-line values regardless of key order', () => {
    const existingHash = hashString('a=first=part\nb=second\n');
    expect(hashVariables({ b: 'second', a: 'first=part' })).toBe(existingHash);
    expect(hashVariables({ a: 'first=part', b: 'second' })).toBe(existingHash);
  });
});
