import { describe, it, expect } from 'vitest';
import { TemplateProcessor, TemplateContext } from '../../../src/services/template/processor';
import { Template, MessageTemplate } from '../../../src/services/template/types';
import { Mustache } from '../../../src/services/template/minimal';
import {
  variableExtractionTemplate,
  variableExtractionTemplateEn,
} from '../../../src/services/template/default-templates/variable-extraction';
import {
  variableValueGenerationTemplate,
  variableValueGenerationTemplateEn,
} from '../../../src/services/template/default-templates/variable-value-generation';

describe('TemplateProcessor (Simplified)', () => {
  describe('processTemplate', () => {
    it('should process simple template without variable substitution', () => {
      const template: Template = {
        id: 'test',
        name: 'Test Template',
        content: 'You are a helpful assistant. Please help with optimization.',
        metadata: {
          version: '1.0',
          lastModified: Date.now(),
          templateType: 'optimize'
        }
      };

      const context: TemplateContext = {
        originalPrompt: 'Write a poem about cats'
      };

      const result = TemplateProcessor.processTemplate(template, context);

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        role: 'system',
        content: 'You are a helpful assistant. Please help with optimization.'
      });
      expect(result[1]).toEqual({
        role: 'user',
        content: 'Write a poem about cats'
      });
    });

    it('should process message template with variable substitution', () => {
      const messageTemplates: MessageTemplate[] = [
        {
          role: 'system',
          content: 'You are a {{role}} expert.'
        },
        {
          role: 'user',
          content: 'Please help me with: {{originalPrompt}}'
        }
      ];

      const template: Template = {
        id: 'test-message',
        name: 'Test Message Template',
        content: messageTemplates,
        metadata: {
          version: '1.0',
          lastModified: Date.now(),
          templateType: 'optimize'
        }
      };

      const context: TemplateContext = {
        role: 'writing',
        originalPrompt: 'creating a novel'
      };

      const result = TemplateProcessor.processTemplate(template, context);

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        role: 'system',
        content: 'You are a writing expert.'
      });
      expect(result[1]).toEqual({
        role: 'user',
        content: 'Please help me with: creating a novel'
      });
    });

    it('should expose helpers.toJson for safe JSON string injection', () => {
      const template: Template = {
        id: 'test-helper-to-json',
        name: 'Test Helper ToJson',
        content: [
          {
            role: 'user',
            content: '{"originalPrompt": {{#helpers.toJson}}{{{originalPrompt}}}{{/helpers.toJson}}}'
          }
        ],
        metadata: {
          version: '1.0',
          lastModified: Date.now(),
          templateType: 'optimize'
        }
      };

      const context: TemplateContext = {
        originalPrompt: 'Line 1\n"quoted"\n<xml>{{item}}</xml>'
      };

      const result = TemplateProcessor.processTemplate(template, context);

      expect(result[0]).toEqual({
        role: 'user',
        content: '{"originalPrompt": "Line 1\\n\\"quoted\\"\\n<xml>{{item}}</xml>"}'
      });
    });

    it('should not allow context to override built-in helpers namespace', () => {
      const template: Template = {
        id: 'test-helper-namespace',
        name: 'Test Helper Namespace',
        content: [
          {
            role: 'user',
            content: '{{#helpers.toJson}}{{{originalPrompt}}}{{/helpers.toJson}}'
          }
        ],
        metadata: {
          version: '1.0',
          lastModified: Date.now(),
          templateType: 'optimize'
        }
      };

      const context: TemplateContext = {
        originalPrompt: 'override-check',
        helpers: {
          toJson: 'not-a-function'
        }
      };

      const result = TemplateProcessor.processTemplate(template, context);

      expect(result[0]).toEqual({
        role: 'user',
        content: '"override-check"'
      });
    });

    // 注：TemplateProcessor 不再负责迭代上下文检查
    // 该检查已移至 PromptService.iteratePrompt/iteratePromptStream 入口处

    it('should handle iteration context with advanced template', () => {
      const template: Template = {
        id: 'test-iterate',
        name: 'Test Iterate Template',
        content: [
          {
            role: 'system',
            content: 'You are an expert prompt optimizer.'
          },
          {
            role: 'user',
            content: 'Original: {{originalPrompt}}\n\nImprove: {{iterateInput}}'
          }
        ],
        metadata: {
          version: '1.0',
          lastModified: Date.now(),
          templateType: 'iterate'
        }
      };

      const context: TemplateContext = {
        originalPrompt: 'Write a story',
        iterateInput: 'Make it more dramatic'
      };

      const result = TemplateProcessor.processTemplate(template, context);

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        role: 'system',
        content: 'You are an expert prompt optimizer.'
      });
      expect(result[1]).toEqual({
        role: 'user',
        content: 'Original: Write a story\n\nImprove: Make it more dramatic'
      });
    });

    it('should not HTML-escape special characters in double-brace template variables', () => {
      const specialText = `A shop sign reading "Tom & Jerry's" <neon> openai/gpt-4o a=b \`code\``;
      const template: Template = {
        id: 'test-plain-text-double-brace',
        name: 'Plain Text Template',
        content: [
          { role: 'system', content: 'Model: {{modelKey}}' },
          { role: 'user', content: 'Prompt: {{originalPrompt}}' }
        ],
        metadata: {
          version: '1.0',
          lastModified: Date.now(),
          templateType: 'optimize'
        }
      };

      const result = TemplateProcessor.processTemplate(template, {
        modelKey: 'openai/gpt-4o',
        originalPrompt: specialText
      });

      expect(result[0].content).toBe('Model: openai/gpt-4o');
      expect(result[1].content).toBe(`Prompt: ${specialText}`);
      // Mustache global escape behavior remains untouched
      expect(Mustache.render('{{v}}', { v: '<&>' })).toBe('&lt;&amp;&gt;');
    });

    it.each([
      variableExtractionTemplate,
      variableExtractionTemplateEn,
    ])('should preserve verbatim prompt content in variable-extraction template ($id, $metadata.language)', (template) => {
      const promptContent = `Return JSON with "Tom & Jerry's" <role> path/to/file a=1`;
      const messages = TemplateProcessor.processTemplate(template, {
        promptContent,
        existingVariableNames: 'a/b, "quoted"',
        hasExistingVariables: true,
      });

      const systemMsg = messages.find((m) => m.role === 'system')?.content ?? '';
      const userMsg = messages.find((m) => m.role === 'user')?.content ?? '';

      expect(systemMsg).toContain('a/b, "quoted"');
      expect(userMsg).toContain(promptContent);
      expect(userMsg).not.toContain('&quot;');
      expect(userMsg).not.toContain('&amp;');
      expect(userMsg).not.toContain('&lt;');
      expect(userMsg).not.toContain('&#x2F;');
    });

    it.each([
      variableValueGenerationTemplate,
      variableValueGenerationTemplateEn,
    ])('should preserve verbatim values in variable-value-generation template ($id, $metadata.language)', (template) => {
      const promptContent = `Use <tag> with "Tom & Jerry's" at https://a.b/c?x=1`;
      const contextVariablesText = `- brand: "Tom & Jerry's" <v1>`;
      const variablesText = `- url: path/to/resource?a=1&b=2`;

      const messages = TemplateProcessor.processTemplate(template, {
        promptContent,
        hasContextVariables: true,
        contextVariablesText,
        contextVariableCount: 1,
        variablesText,
        variableCount: 1,
      });

      const userMsg = messages.find((m) => m.role === 'user')?.content ?? '';

      expect(userMsg).toContain(promptContent);
      expect(userMsg).toContain(contextVariablesText);
      expect(userMsg).toContain(variablesText);
      expect(userMsg).not.toContain('&quot;');
      expect(userMsg).not.toContain('&amp;');
      expect(userMsg).not.toContain('&lt;');
      expect(userMsg).not.toContain('&#x2F;');
    });
  });

  describe('processConversationMessages', () => {
    it('should not HTML-escape special characters in user conversation variables', () => {
      const messages = TemplateProcessor.processConversationMessages(
        [
          { role: 'system', content: 'Use model {{model}}' },
          { role: 'user', content: 'Translate: {{text}}' },
        ],
        {
          model: 'openai/gpt-4o',
          text: `A sign reading "Tom & Jerry's" <neon> a=b`,
        },
      );

      expect(messages).toEqual([
        { role: 'system', content: 'Use model openai/gpt-4o' },
        { role: 'user', content: `Translate: A sign reading "Tom & Jerry's" <neon> a=b` },
      ]);
    });

    // The workspaces fill in the variables before they send the messages.
    it.each([
      ['a placeholder', 'Write a poem about {{topic}}.'],
      ['JSX', "<p style={{ color: 'red' }}>Hi</p>"],
      ['a Handlebars block', '{{#if ok}}yes{{/if}}'],
      ['an unclosed tag', 'Start with {{ to open'],
    ])('should keep %s in an already rendered message', (_name, content) => {
      const messages = [{ role: 'user' as const, content }];

      expect(TemplateProcessor.processConversationMessages(messages, {})).toEqual(messages);
    });
  });
});
