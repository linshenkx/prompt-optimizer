// Utilities for working with {{var}} placeholders.
// Intentionally skips Mustache control tags (e.g. {{#if}}, {{/if}}, {{> partial}}, {{& raw}}).

export const MAX_VARIABLE_VALUE_LENGTH = 10000

const FORBIDDEN_PREFIX_PATTERN = /^[#/^!>&]/u
const RESERVED_VARIABLE_NAMES = new Set(['__proto__', 'prototype', 'constructor'])

export const isValidVariableName = (name: string): boolean =>
  name.length > 0 && name.length <= 50 &&
  !/^[\d]|[\s{}]/u.test(name) && !FORBIDDEN_PREFIX_PATTERN.test(name) && !RESERVED_VARIABLE_NAMES.has(name)

const getVariable = (variables: Record<string, string>, name: string) =>
  Object.prototype.hasOwnProperty.call(variables, name) ? variables[name] : undefined

// Variable name cannot contain whitespace, but we allow whitespace around it:
// - valid: {{foo}}, {{ foo }}
// - invalid: {{ foo bar }} (variable name contains whitespace)
// Also disallow names starting with a digit.
const VARIABLE_PATTERN = /\{\{\s*([^\d{}\s][^{}\s]*)\s*\}\}/gu;

export type ForbiddenTemplateSyntax = 'triple_braces' | 'ampersand_unescaped';

const isMustacheControlTag = (name: string): boolean => {
  const trimmed = name.trim();
  return FORBIDDEN_PREFIX_PATTERN.test(trimmed)
};

export const scanVariableNames = (content: string): string[] => {
  const result: string[] = [];
  if (!content) return result;

  const seen = new Set<string>();
  for (const match of content.matchAll(VARIABLE_PATTERN)) {
    const rawName = String(match[1] || '').trim();
    if (!rawName) continue;
    if (isMustacheControlTag(rawName)) continue;
    if (!isValidVariableName(rawName)) continue;
    if (seen.has(rawName)) continue;
    seen.add(rawName);
    result.push(rawName);
  }

  return result;
};

export const pickUsedVariables = (
  templates: readonly string[],
  variables: Record<string, string>,
): Record<string, string> | undefined => {
  const used = new Set(templates.flatMap((template) => scanVariableNames(template)));
  const entries = Object.entries(variables).filter(([name]) => used.has(name));
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

export const findForbiddenTemplateSyntax = (
  content: string,
): ForbiddenTemplateSyntax[] => {
  if (!content) return [];

  const found: ForbiddenTemplateSyntax[] = [];
  if (/\{\{\{[\s\S]*?\}\}\}/u.test(content)) found.push('triple_braces');
  if (/\{\{\s*&/u.test(content)) found.push('ampersand_unescaped');
  return found;
};

export const findMissingVariables = (
  content: string,
  variables: Record<string, string>,
): string[] => {
  const used = scanVariableNames(content);
  return used.filter((name) => {
    const value = getVariable(variables, name);
    if (value === undefined) return true;
    return String(value).trim() === '';
  });
};

export class PromptRenderLimitError extends Error {
  constructor() {
    super('Rendered prompt exceeds the allowed length')
    this.name = 'PromptRenderLimitError'
  }
}

export const replaceVariablesInContent = (
  content: string,
  variables: Record<string, string>,
  maxRenderedLength = Number.POSITIVE_INFINITY,
): string => {
  if (!content) return content;

  let renderedLength = 0;
  let previousEnd = 0;
  const rendered = content.replace(VARIABLE_PATTERN, (match, varName, offset: number) => {
    const name = String(varName || '').trim();
    const value = isValidVariableName(name) ? getVariable(variables, name) : undefined;
    // Keep the placeholder if the variable is not provided.
    const replacement = value === undefined ? match : String(value);
    renderedLength += offset - previousEnd + replacement.length;
    if (renderedLength > maxRenderedLength) throw new PromptRenderLimitError();
    previousEnd = offset + match.length;
    return replacement;
  });
  if (rendered.length > maxRenderedLength) throw new PromptRenderLimitError();
  return rendered;
};

export const hashString = (input: string): string => {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = ((hash << 5) + hash) ^ input.charCodeAt(i);
  }
  return (hash >>> 0).toString(36);
};

export const stableStringifyVars = (vars: Record<string, string>): string => {
  const entries = Object.keys(vars).sort().map((key) => [key, String(vars[key] ?? '')] as const);
  // Preserve existing fingerprints where the legacy separators are unambiguous.
  if (entries.some(([key, value]) => /[=\n]/u.test(key) || value.includes('\n'))) {
    return JSON.stringify(entries);
  }
  return entries.map(([key, value]) => `${key}=${value}\n`).join('');
};

export const hashVariables = (vars: Record<string, string>): string => {
  return hashString(stableStringifyVars(vars));
};

export type PromptExecutionContext = {
  variables: Record<string, string>;
  variablesHash: string;
  missingVariables: string[];
  renderedContent: string;
  forbiddenTemplateSyntax: ForbiddenTemplateSyntax[];
};

export const buildPromptExecutionContext = (
  content: string,
  variables: Record<string, string>,
  maxRenderedLength?: number,
): PromptExecutionContext => {
  return {
    variables,
    variablesHash: hashVariables(variables),
    missingVariables: findMissingVariables(content, variables),
    renderedContent: replaceVariablesInContent(content, variables, maxRenderedLength),
    forbiddenTemplateSyntax: findForbiddenTemplateSyntax(content),
  };
};

export type ConversationExecutionContext<TMessage extends { content: string }> = {
  variables: Record<string, string>;
  variablesHash: string;
  missingVariables: string[];
  renderedMessages: TMessage[];
  forbiddenTemplateSyntax: ForbiddenTemplateSyntax[];
};

export const buildConversationExecutionContext = <TMessage extends { content: string }>(
  messages: TMessage[],
  variables: Record<string, string>,
): ConversationExecutionContext<TMessage> => {
  const missing = new Set<string>();
  const forbidden = new Set<ForbiddenTemplateSyntax>();

  const renderedMessages = (messages || []).map((msg) => {
    const ctx = buildPromptExecutionContext(msg.content || '', variables);
    ctx.missingVariables.forEach((name) => missing.add(name));
    ctx.forbiddenTemplateSyntax.forEach((syntax) => forbidden.add(syntax));
    return { ...msg, content: ctx.renderedContent };
  });

  return {
    variables,
    variablesHash: hashVariables(variables),
    missingVariables: Array.from(missing),
    renderedMessages,
    forbiddenTemplateSyntax: Array.from(forbidden),
  };
};
